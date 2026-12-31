package net.osmic.backend.media;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Set;
import java.util.zip.CRC32;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Удаление метаданных (EXIF с координатами, XMP, IPTC, комментарии, миниатюры, данные после конца файла)
 * из картинок, уже прошедших {@link ImageSupport#validate}.
 * Работает на уровне контейнера, без перекодирования: качество и анимация не меняются.
 * Действует «белый список»: остаётся только то, что нужно для отображения, всё незнакомое удаляется.
 * Из EXIF сохраняется только поворот: он записывается заново в минимальном блоке.
 * Повреждённый файл отклоняется с ошибкой invalid_image, исходные байты никогда не возвращаются «как есть».
 */
public final class ImageMetadata {
    private ImageMetadata() {}

    private static final Set<String> PNG_KEEP = Set.of("IHDR", "PLTE", "IDAT", "IEND", "tRNS", "bKGD", "sBIT", "pHYs",
            "gAMA", "cHRM", "sRGB", "iCCP", "cICP", "mDCV", "cLLI",     // цвет
            "acTL", "fcTL", "fdAT");                                     // анимация (APNG)
    private static final byte[] PNG_SIGNATURE = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    /** @param type тип из {@link ImageSupport.Detected#type()} */
    public static byte[] strip(byte[] b, String type) {
        return switch (type) {
            case "jpg" -> jpeg(b);
            case "png" -> png(b);
            case "gif" -> gif(b);
            case "webp" -> webp(b);
            default -> throw bad();
        };
    }

    private static ApiException bad() {
        return new ApiException(HttpStatus.BAD_REQUEST, "invalid_image", "Файл изображения повреждён");
    }

    /** Проверяет, что в b[pos, end) есть ещё n байт. n — long, чтобы 32-битные длины из файла не переполнялись. */
    private static void need(int pos, long n, int end) {
        if (n < 0 || n > end - pos) throw bad();
    }

    // ---------- JPEG ----------
    private static byte[] jpeg(byte[] b) {
        need(0, 2, b.length);
        if (u8(b, 0) != 0xFF || u8(b, 1) != 0xD8) throw bad();
        ByteArrayOutputStream out = new ByteArrayOutputStream(b.length + 64);
        out.write(b, 0, 2);
        int pos = 2;
        boolean frame = false, scan = false, exif = false;
        while (true) {
            need(pos, 2, b.length);
            if (u8(b, pos) != 0xFF) throw bad();
            while (pos < b.length && u8(b, pos) == 0xFF) pos++;          // перед маркером допустимы лишние FF
            need(pos, 1, b.length);
            int marker = u8(b, pos++);
            if (marker == 0xD9) {                                        // EOI: всё, что дальше, отбрасываем
                if (!scan) throw bad();
                out.write(0xFF);
                out.write(marker);
                return out.toByteArray();
            }
            need(pos, 2, b.length);
            int len = u16(b, pos, false);                                // длина включает сами два байта
            if (len < 2) throw bad();
            need(pos, len, b.length);
            int data = pos + 2, size = len - 2;
            pos += len;

            if (isFrameHeader(marker)) {
                if (frame) throw bad();
                frame = true;
                segment(out, marker, b, data, size);
            } else if (marker == 0xDA) {
                if (!frame) throw bad();
                scan = true;
                segment(out, marker, b, data, size);
                int end = entropyEnd(b, pos);
                out.write(b, pos, end - pos);
                pos = end;
            } else if (marker == 0xC4 || marker == 0xCC || marker == 0xDB || marker == 0xDC || marker == 0xDD) {
                segment(out, marker, b, data, size);                     // DHT, DAC, DQT, DNL, DRI
            } else if (marker == 0xE0 && size >= 14 && startsWith(b, data, size, "JFIF\0")) {
                byte[] jfif = Arrays.copyOfRange(b, data, data + 14);
                jfif[12] = 0;                                            // без встроенной миниатюры
                jfif[13] = 0;
                segment(out, marker, jfif, 0, jfif.length);
            } else if (marker == 0xE1 && !exif && startsWith(b, data, size, "Exif\0")) {
                exif = true;                                             // учитывается только первый блок, как в браузерах
                int o = size < 6 ? 1 : orientation(b, data + 6, size - 6);
                if (o > 1 && !scan) {
                    byte[] tiff = orientationTiff(o);
                    byte[] payload = new byte[6 + tiff.length];
                    System.arraycopy(ascii("Exif\0\0"), 0, payload, 0, 6);
                    System.arraycopy(tiff, 0, payload, 6, tiff.length);
                    segment(out, marker, payload, 0, payload.length);
                }
            } else if (marker == 0xE2 && size >= 14 && startsWith(b, data, size, "ICC_PROFILE\0")) {
                segment(out, marker, b, data, size);
            } else if (marker == 0xEE && size >= 12 && startsWith(b, data, size, "Adobe")) {
                segment(out, marker, b, data, 12);                       // способ хранения цвета (CMYK/YCCK/RGB)
            } else if ((marker >= 0xE0 && marker <= 0xEF) || marker == 0xFE) {
                continue;                                                // прочие APPn (XMP, IPTC, MPF, C2PA…) и комментарии
            } else {
                throw bad();
            }
        }
    }

    /** SOF0–SOF15, кроме DHT (C4), JPG (C8) и DAC (CC). */
    private static boolean isFrameHeader(int m) {
        return m >= 0xC0 && m <= 0xCF && m != 0xC4 && m != 0xC8 && m != 0xCC;
    }

    /** Конец сжатых данных: позиция FF следующего маркера (FF00 и RSTn — часть данных). */
    private static int entropyEnd(byte[] b, int pos) {
        while (pos < b.length) {
            if (u8(b, pos) != 0xFF) { pos++; continue; }
            int start = pos;
            while (pos < b.length && u8(b, pos) == 0xFF) pos++;
            if (pos == b.length) break;
            int m = u8(b, pos);
            if (m != 0 && (m < 0xD0 || m > 0xD7)) return start;
            pos++;
        }
        throw bad();                                                     // файл обрывается без EOI
    }

    private static void segment(ByteArrayOutputStream out, int marker, byte[] src, int off, int size) {
        out.write(0xFF);
        out.write(marker);
        out.write((size + 2) >> 8);
        out.write(size + 2);
        out.write(src, off, size);
    }

    // ---------- PNG и APNG ----------
    private static byte[] png(byte[] b) {
        need(0, 8, b.length);
        for (int i = 0; i < 8; i++) if (b[i] != PNG_SIGNATURE[i]) throw bad();
        ByteArrayOutputStream out = new ByteArrayOutputStream(b.length + 64);
        out.write(b, 0, 8);
        int pos = 8;
        boolean first = true, pixels = false, exif = false;
        while (true) {
            need(pos, 12, b.length);
            long len = u32(b, pos, false);
            need(pos, len + 12, b.length);
            int size = (int) len, data = pos + 8;
            for (int i = pos + 4; i < data; i++) if (!isLetter(b[i])) throw bad();
            String name = new String(b, pos + 4, 4, StandardCharsets.ISO_8859_1);
            if (first != name.equals("IHDR") || (first && size != 13)) throw bad();
            first = false;
            if (PNG_KEEP.contains(name)) {
                if (crc(b, pos + 4, size + 4) != u32(b, data + size, false)) throw bad();
                out.write(b, pos, size + 12);
                if (name.equals("IDAT")) pixels = true;
                if (name.equals("IEND")) {                               // всё, что дальше, отбрасываем
                    if (!pixels || size != 0) throw bad();
                    return out.toByteArray();
                }
            } else if (name.equals("eXIf")) {
                int o = exif ? 1 : exifOrientation(b, data, size);
                exif = true;
                if (o > 1) pngChunk(out, name, orientationTiff(o));
            } else if (Character.isUpperCase(name.charAt(0))) {
                throw bad();                                             // неизвестный обязательный блок: файл не прочитать
            }
            pos = data + size + 4;
        }
    }

    private static void pngChunk(ByteArrayOutputStream out, String name, byte[] data) {
        byte[] body = new byte[4 + data.length];
        System.arraycopy(ascii(name), 0, body, 0, 4);
        System.arraycopy(data, 0, body, 4, data.length);
        be32(out, data.length);
        out.writeBytes(body);
        be32(out, crc(body, 0, body.length));
    }

    private static long crc(byte[] b, int off, int len) {
        CRC32 c = new CRC32();
        c.update(b, off, len);
        return c.getValue();
    }

    private static boolean isLetter(byte c) { return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'); }

    // ---------- GIF ----------
    private static byte[] gif(byte[] b) {
        need(0, 13, b.length);
        if (!startsWith(b, 0, b.length, "GIF87a") && !startsWith(b, 0, b.length, "GIF89a")) throw bad();
        ByteArrayOutputStream out = new ByteArrayOutputStream(b.length);
        int pos = 13 + colorTable(u8(b, 10));
        need(0, pos, b.length);
        out.write(b, 0, pos);
        boolean image = false;
        while (true) {
            need(pos, 1, b.length);
            int start = pos;
            int block = u8(b, pos++);
            if (block == 0x3B) {                                         // конец файла: всё, что дальше, отбрасываем
                if (!image) throw bad();
                out.write(block);
                return out.toByteArray();
            }
            if (block == 0x2C) {                                         // кадр
                need(pos, 9, b.length);
                int head = 9 + colorTable(u8(b, pos + 8)) + 1;           // + минимальный размер кода LZW
                need(pos, head, b.length);
                pos = subBlocksEnd(b, pos + head);
                out.write(b, start, pos - start);
                image = true;
            } else if (block == 0x21) {                                  // расширение
                need(pos, 1, b.length);
                int label = u8(b, pos++);
                int data = pos;
                pos = subBlocksEnd(b, data);
                if (label == 0xF9) {                                     // задержка и прозрачность кадра
                    if (pos - data != 6 || b[data] != 4) throw bad();
                    out.write(b, start, pos - start);
                } else if (label == 0xFF && b[data] == 11) {
                    if (startsWith(b, data + 1, 11, "NETSCAPE2.0") || startsWith(b, data + 1, 11, "ANIMEXTS1.0"))
                        gifLoop(out, b, start, data + 12);
                    else if (startsWith(b, data + 1, 11, "ICCRGBG1012"))
                        out.write(b, start, pos - start);
                }
            } else {
                throw bad();
            }
        }
    }

    /** Повтор анимации: заголовок расширения и только блок со счётчиком (03 01 lo hi). */
    private static void gifLoop(ByteArrayOutputStream out, byte[] b, int start, int sub) {
        for (int p = sub; b[p] != 0; p += 1 + u8(b, p)) {                // границы уже проверил subBlocksEnd
            if (b[p] == 3 && b[p + 1] == 1) {
                out.write(b, start, sub - start);
                out.write(b, p, 4);
                out.write(0);
                return;
            }
        }
    }

    private static int colorTable(int flags) { return (flags & 0x80) == 0 ? 0 : 3 << ((flags & 7) + 1); }

    /** Позиция сразу за цепочкой блоков данных, включая завершающий нулевой байт. */
    private static int subBlocksEnd(byte[] b, int pos) {
        while (true) {
            need(pos, 1, b.length);
            int size = u8(b, pos++);
            if (size == 0) return pos;
            need(pos, size, b.length);
            pos += size;
        }
    }

    // ---------- WebP ----------
    private static byte[] webp(byte[] b) {
        need(0, 12, b.length);
        if (!startsWith(b, 0, 4, "RIFF") || !startsWith(b, 8, 4, "WEBP")) throw bad();
        long riff = u32(b, 4, true);
        if (riff < 4) throw bad();
        need(8, riff, b.length);
        int end = 8 + (int) riff;                                        // всё, что дальше, отбрасываем

        ByteArrayOutputStream out = new ByteArrayOutputStream(b.length + 64);
        int pos = 12, flags = 0;
        boolean first = true, extended = false, image = false, exif = false, orientation = false;
        while (pos < end) {
            int size = riffSize(b, pos, end), data = pos + 8;
            String name = new String(b, pos, 4, StandardCharsets.ISO_8859_1);
            if (first && !name.equals("VP8X") && !name.equals("VP8 ") && !name.equals("VP8L")) throw bad();
            switch (name) {
                case "VP8X" -> {
                    if (!first || size != 10) throw bad();
                    extended = true;
                    flags = u8(b, data);
                    riffChunk(out, name, b, data, size);
                }
                case "VP8 ", "VP8L" -> {
                    if (image) throw bad();
                    image = true;
                    riffChunk(out, name, b, data, size);
                }
                case "ANMF" -> {
                    if (!extended) throw bad();
                    image = true;
                    byte[] frame = webpFrame(b, data, size);
                    riffChunk(out, name, frame, 0, frame.length);
                }
                case "ICCP", "ANIM", "ALPH" -> { if (extended) riffChunk(out, name, b, data, size); }
                case "EXIF" -> {
                    int o = exif || !extended ? 1 : exifOrientation(b, data, size);
                    exif = true;
                    if (o > 1) {
                        byte[] tiff = orientationTiff(o);
                        riffChunk(out, name, tiff, 0, tiff.length);
                        orientation = true;
                    }
                }
                default -> { }                                           // XMP и незнакомые блоки
            }
            first = false;
            pos = nextRiff(data, size, end);
        }
        if (!image) throw bad();

        byte[] chunks = out.toByteArray();
        if (extended) chunks[8] = (byte) ((flags & ~0x0C) | (orientation ? 0x08 : 0));   // признаки EXIF (08) и XMP (04)
        ByteArrayOutputStream file = new ByteArrayOutputStream(chunks.length + 12);
        file.writeBytes(ascii("RIFF"));
        le32(file, chunks.length + 4);
        file.writeBytes(ascii("WEBP"));
        file.writeBytes(chunks);
        return file.toByteArray();
    }

    /** Кадр анимации: 16 байт параметров и вложенные блоки; среди них тоже могут быть посторонние. */
    private static byte[] webpFrame(byte[] b, int pos, int size) {
        int end = pos + size;
        need(pos, 16, end);
        ByteArrayOutputStream out = new ByteArrayOutputStream(size + 1);
        out.write(b, pos, 16);
        pos += 16;
        boolean image = false;
        while (pos < end) {
            int len = riffSize(b, pos, end), data = pos + 8;
            String name = new String(b, pos, 4, StandardCharsets.ISO_8859_1);
            boolean bitstream = name.equals("VP8 ") || name.equals("VP8L");
            if (bitstream && image) throw bad();
            if (bitstream || name.equals("ALPH")) riffChunk(out, name, b, data, len);
            image |= bitstream;
            pos = nextRiff(data, len, end);
        }
        if (!image) throw bad();
        return out.toByteArray();
    }

    private static int riffSize(byte[] b, int pos, int end) {
        need(pos, 8, end);
        long size = u32(b, pos + 4, true);
        need(pos + 8, size, end);
        return (int) size;
    }

    /** Блоки выровнены по чётной границе; у последнего байт выравнивания может отсутствовать. */
    private static int nextRiff(int data, int size, int end) { return Math.min(end, data + size + (size & 1)); }

    private static void riffChunk(ByteArrayOutputStream out, String name, byte[] src, int off, int size) {
        out.writeBytes(ascii(name));
        le32(out, size);
        out.write(src, off, size);
        if ((size & 1) == 1) out.write(0);
    }

    // ---------- поворот из EXIF ----------
    /** В PNG и WebP блок начинается сразу с TIFF, но некоторые программы добавляют префикс из JPEG. */
    private static int exifOrientation(byte[] b, int off, int size) {
        return size >= 6 && startsWith(b, off, size, "Exif\0") ? orientation(b, off + 6, size - 6) : orientation(b, off, size);
    }

    /** Поворот 2–8 или 1, если его нет. Испорченный EXIF картинку не портит: он всё равно удаляется. */
    private static int orientation(byte[] b, int off, int size) {
        if (size < 14) return 1;
        boolean le = b[off] == 'I' && b[off + 1] == 'I';
        if (!le && !(b[off] == 'M' && b[off + 1] == 'M')) return 1;
        if (u16(b, off + 2, le) != 42) return 1;
        long ifd = u32(b, off + 4, le);
        if (ifd < 8 || ifd > size - 2) return 1;
        int count = u16(b, off + (int) ifd, le);
        int entry = (int) ifd + 2;
        for (int i = 0; i < count && entry <= size - 12; i++, entry += 12) {
            if (u16(b, off + entry, le) != 0x0112) continue;
            if (u16(b, off + entry + 2, le) != 3 || u32(b, off + entry + 4, le) != 1) return 1;
            int v = u16(b, off + entry + 8, le);
            return v >= 2 && v <= 8 ? v : 1;
        }
        return 1;
    }

    /** Минимальный TIFF с единственным полем Orientation. */
    private static byte[] orientationTiff(int value) {
        return new byte[]{'M', 'M', 0, 42, 0, 0, 0, 8,
                0, 1,                                                    // одно поле
                0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte) value, 0, 0,
                0, 0, 0, 0};                                             // следующего раздела нет
    }

    // ---------- байты ----------
    private static byte[] ascii(String s) { return s.getBytes(StandardCharsets.ISO_8859_1); }

    private static boolean startsWith(byte[] b, int off, int size, String s) {
        if (size < s.length()) return false;
        for (int i = 0; i < s.length(); i++) if (b[off + i] != s.charAt(i)) return false;
        return true;
    }

    private static int u8(byte[] b, int i) { return b[i] & 0xFF; }

    private static int u16(byte[] b, int i, boolean le) {
        return le ? u8(b, i) | u8(b, i + 1) << 8 : u8(b, i) << 8 | u8(b, i + 1);
    }

    private static long u32(byte[] b, int i, boolean le) {
        return le ? u16(b, i, true) | (long) u16(b, i + 2, true) << 16 : (long) u16(b, i, false) << 16 | u16(b, i + 2, false);
    }

    private static void be32(ByteArrayOutputStream out, long v) {
        out.write((int) (v >> 24)); out.write((int) (v >> 16)); out.write((int) (v >> 8)); out.write((int) v);
    }

    private static void le32(ByteArrayOutputStream out, int v) {
        out.write(v); out.write(v >> 8); out.write(v >> 16); out.write(v >> 24);
    }
}
