package net.osmic.backend.media;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Random;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import net.osmic.backend.common.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;

class ImageSupportTest {
    private static byte[] img(String fmt, int w, int h) throws Exception {
        BufferedImage i = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(i, fmt, o);
        return o.toByteArray();
    }

    @Test void acceptsPng() throws Exception {
        ImageSupport.Detected d = ImageSupport.validate(img("png", 64, 64), 100_000, 1024);
        assertEquals("png", d.type()); assertFalse(d.animated());
    }
    @Test void acceptsJpegAndGif() throws Exception {
        assertEquals("jpg", ImageSupport.validate(img("jpg", 32, 32), 100_000, 1024).type());
        assertEquals("gif", ImageSupport.validate(img("gif", 32, 32), 100_000, 1024).type());
    }
    @Test void rejectsTooBigDimensions() { assertThrows(ApiException.class, () -> ImageSupport.validate(img("png", 300, 300), 1_000_000, 200)); }
    @Test void rejectsTooLargeFile() { assertThrows(ApiException.class, () -> ImageSupport.validate(img("png", 64, 64), 20, 1024)); }
    @Test void rejectsSvgAndText() {
        assertThrows(ApiException.class, () -> ImageSupport.validate("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>".getBytes(), 10_000, 1024));
        assertThrows(ApiException.class, () -> ImageSupport.validate("hello world, this is not an image".getBytes(), 10_000, 1024));
    }

    // --- повреждённые PNG: только 400 invalid_image, никаких других исключений ---

    /** Подпись PNG (8) + блок IHDR (25): сюда вставляются дополнительные блоки. */
    private static final int AFTER_IHDR = 33;

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] p : parts) o.writeBytes(p);
        return o.toByteArray();
    }
    /** Корректный блок PNG с верной CRC. */
    private static byte[] chunk(String name, byte[] data) {
        byte[] n = name.getBytes(StandardCharsets.ISO_8859_1);
        CRC32 crc = new CRC32();
        crc.update(n); crc.update(data);
        return ByteBuffer.allocate(12 + data.length).putInt(data.length).put(n).put(data).putInt((int) crc.getValue()).array();
    }
    /** Блок, у которого заявленная длина не совпадает с настоящей. */
    private static byte[] lyingChunk(String name, long declared, int actual) {
        return ByteBuffer.allocate(12 + actual).putInt((int) declared).put(name.getBytes(StandardCharsets.ISO_8859_1)).array();
    }
    private static byte[] insertAfterIhdr(byte[] png, byte[]... chunks) {
        return concat(Arrays.copyOf(png, AFTER_IHDR), concat(chunks), Arrays.copyOfRange(png, AFTER_IHDR, png.length));
    }
    private static byte[] apng() throws Exception {
        byte[] acTL = ByteBuffer.allocate(8).putInt(1).putInt(0).array();
        byte[] fcTL = ByteBuffer.allocate(26).putInt(0).putInt(16).putInt(16).putInt(0).putInt(0).putShort((short) 1).putShort((short) 10).array();
        return insertAfterIhdr(img("png", 16, 16), chunk("acTL", acTL), chunk("fcTL", fcTL));
    }
    private static byte[] webpVp8x(int w, int h, boolean animated) {
        byte[] b = new byte[40];
        System.arraycopy("RIFF".getBytes(), 0, b, 0, 4);
        b[4] = 32;
        System.arraycopy("WEBPVP8X".getBytes(), 0, b, 8, 8);
        b[16] = 10;
        b[20] = (byte) (animated ? 0x02 : 0);
        b[24] = (byte) (w - 1); b[25] = (byte) ((w - 1) >> 8);
        b[27] = (byte) (h - 1); b[28] = (byte) ((h - 1) >> 8);
        return b;
    }
    private static ImageSupport.Detected validate(byte[] b) { return ImageSupport.validate(b, 1_000_000, 1024); }
    private static void assertInvalid(byte[] b) {
        ApiException e = assertThrows(ApiException.class, () -> validate(b));
        assertEquals(HttpStatus.BAD_REQUEST, e.status());
        assertEquals("invalid_image", e.code());
    }

    @ParameterizedTest
    @ValueSource(longs = {0x7FFFFFFFL, 0x80000000L, 0xFFFFFFFFL, 0x7FFFFFF3L, 0x7FFFFFF4L, 0xFFFFFFF4L})
    void rejectsHugeChunkLength(long len) throws Exception {
        byte[] png = img("png", 16, 16);
        for (String name : new String[]{"tEXt", "acTL", "IDAT"}) assertInvalid(insertAfterIhdr(png, lyingChunk(name, len, 4)));
    }
    @Test void rejectsChunksThatOverflowOnlyWhenAddedUp() throws Exception {
        byte[] png = img("png", 16, 16);
        // Одна такая длина помещается в int, а вместе с уже пройденными блоками позиция выходит за Integer.MAX_VALUE.
        assertInvalid(insertAfterIhdr(png, chunk("tEXt", new byte[1000]), chunk("tEXt", new byte[1000]),
                lyingChunk("tEXt", Integer.MAX_VALUE - 1000L, 4)));
        // Сумма заявленных длин больше 2^32: при счёте в int позиция вернулась бы внутрь файла.
        assertInvalid(insertAfterIhdr(png, lyingChunk("tEXt", 0x7FFFFFF0L, 4), lyingChunk("tEXt", 0x7FFFFFF0L, 4), lyingChunk("tEXt", 0x40L, 4)));
    }
    @Test void rejectsPngCutBeforeEndOfFirstIdat() throws Exception {
        byte[] png = insertAfterIhdr(img("png", 16, 16), chunk("tEXt", "Comment\0hi".getBytes(StandardCharsets.ISO_8859_1)));
        int idat = new String(png, StandardCharsets.ISO_8859_1).indexOf("IDAT") - 4;
        int idatEnd = idat + 12 + ByteBuffer.wrap(png).getInt(idat);
        // Все обрезки: внутри заголовка блока, внутри данных и внутри CRC.
        for (int n = 0; n < idatEnd; n++) assertInvalid(Arrays.copyOf(png, n));
        assertEquals("png", validate(png).type());
    }
    @Test void rejectsChunkLongerThanFileByOneByte() throws Exception {
        byte[] head = Arrays.copyOf(img("png", 16, 16), AFTER_IHDR);
        assertInvalid(concat(head, lyingChunk("IDAT", 11, 10)));
        assertEquals("png", validate(concat(head, lyingChunk("IDAT", 10, 10))).type());
    }
    @Test void acceptsPngWithExtraChunksAndTrailingBytes() throws Exception {
        byte[] png = img("png", 16, 16);
        assertFalse(validate(insertAfterIhdr(png, chunk("tEXt", new byte[500]), chunk("gAMA", new byte[4]), chunk("tEXt", new byte[0]))).animated());
        // Лишние байты после IEND встречаются в обычных файлах и раньше принимались.
        assertEquals("png", validate(concat(png, new byte[]{1, 2, 3, (byte) 0xFF, (byte) 0xFF})).type());
    }
    @Test void detectsApngOnlyBeforeIdat() throws Exception {
        ImageSupport.Detected d = validate(apng());
        assertEquals("png", d.type()); assertTrue(d.animated());
        byte[] png = img("png", 16, 16);
        int iend = png.length - 12;
        assertFalse(validate(concat(Arrays.copyOf(png, iend), chunk("acTL", new byte[8]), Arrays.copyOfRange(png, iend, png.length))).animated());
    }
    @Test void acceptsWebpVp8x() {
        ImageSupport.Detected d = validate(webpVp8x(64, 32, true));
        assertEquals("webp", d.type()); assertTrue(d.animated());
        assertInvalid(webpVp8x(1025, 32, false));
    }

    /** Случайная порча файлов всех форматов (seed постоянный): validate либо возвращает результат, либо бросает ApiException. */
    @Test void mutatedFilesNeverCauseOtherExceptions() throws Exception {
        Map<String, byte[]> seeds = new LinkedHashMap<>();
        seeds.put("png", img("png", 16, 16));
        seeds.put("apng", apng());
        seeds.put("jpg", img("jpg", 16, 16));
        seeds.put("gif", img("gif", 16, 16));
        seeds.put("webp", webpVp8x(16, 16, true));
        byte[] edge = {0, 1, 0x7F, (byte) 0x80, (byte) 0xFF};
        Random rnd = new Random(20260101L);
        for (Map.Entry<String, byte[]> s : seeds.entrySet()) {
            int accepted = 0, rejected = 0;
            for (int n = 0; n < 4000; n++) {
                byte[] b = s.getValue().clone();
                if (rnd.nextInt(4) == 0) b = Arrays.copyOf(b, rnd.nextInt(b.length + 1));
                for (int k = rnd.nextInt(6); k > 0 && b.length > 4; k--) {
                    int at = 4 + rnd.nextInt(b.length - 4);        // подпись не трогаем, чтобы дойти до разбора формата
                    if (rnd.nextInt(3) == 0) for (int j = at; j < Math.min(at + 4, b.length); j++) b[j] = edge[rnd.nextInt(edge.length)];
                    else b[at] = (byte) rnd.nextInt(256);
                }
                try {
                    validate(b);
                    accepted++;
                } catch (ApiException e) {
                    rejected++;
                } catch (Throwable t) {
                    fail(s.getKey() + ", шаг " + n + ": " + t + ", файл " + java.util.HexFormat.of().formatHex(b), t);
                }
            }
            assertTrue(accepted > 0 && rejected > 0, s.getKey() + ": принято " + accepted + ", отклонено " + rejected);
        }
    }
}
