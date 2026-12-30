package net.osmic.backend.media;

import java.io.ByteArrayInputStream;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Проверка загружаемых картинок (предметы магазина, аватары и баннеры гильдий).
 * Тип определяется по содержимому, а не по имени файла; SVG и прочие форматы запрещены (XSS).
 * Файл хранится как есть (чтобы сохранить анимацию) и отдаётся с правильным Content-Type и nosniff.
 */
public final class ImageSupport {
    private ImageSupport() {}

    public record Detected(String type, String mime, boolean animated) {}

    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, "invalid_image", m); }

    public static String mime(String type) {
        return switch (type) {
            case "png" -> "image/png";
            case "jpg" -> "image/jpeg";
            case "gif" -> "image/gif";
            case "webp" -> "image/webp";
            default -> "application/octet-stream";
        };
    }

    public static Detected validate(byte[] b, int maxBytes, int maxDim) {
        if (b == null || b.length < 16) throw bad("Файл пустой или повреждён");
        if (b.length > maxBytes) throw bad("Файл больше " + (maxBytes / 1024) + " КБ");
        String type;
        boolean animated = false;
        int w = -1, h = -1;

        if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            type = "png";
            // Блоки до первого IDAT: acTL означает APNG. Позиция в long: длина из файла (до 2^32-1) не переполнит её.
            long pos = 8;
            for (boolean idat = false; !idat; ) {
                if (pos + 12 > b.length) throw bad("Файл PNG повреждён");
                int p = (int) pos;
                long len = ((b[p] & 0xFFL) << 24) | ((b[p + 1] & 0xFFL) << 16) | ((b[p + 2] & 0xFFL) << 8) | (b[p + 3] & 0xFFL);
                pos += 12 + len;                            // длина, имя, данные, CRC
                if (pos > b.length) throw bad("Файл PNG повреждён");
                String name = new String(b, p + 4, 4, java.nio.charset.StandardCharsets.ISO_8859_1);
                if (name.equals("acTL")) animated = true;
                idat = name.equals("IDAT");
            }
        } else if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            type = "jpg";
        } else if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') {
            type = "gif";
            int frames = 0;                                 // кадры = блоки управления графикой 21 F9 04
            for (int i = 0; i + 2 < b.length && frames < 2; i++)
                if ((b[i] & 0xFF) == 0x21 && (b[i + 1] & 0xFF) == 0xF9 && b[i + 2] == 0x04) frames++;
            animated = frames > 1;
        } else if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            type = "webp";
            if (b.length > 30 && b[12] == 'V' && b[13] == 'P' && b[14] == '8' && b[15] == 'X') {
                animated = (b[20] & 0x02) != 0;
                w = 1 + ((b[24] & 0xFF) | ((b[25] & 0xFF) << 8) | ((b[26] & 0xFF) << 16));
                h = 1 + ((b[27] & 0xFF) | ((b[28] & 0xFF) << 8) | ((b[29] & 0xFF) << 16));
            }
        } else {
            throw bad("Поддерживаются PNG, JPG, GIF и WebP");
        }

        if (!type.equals("webp")) {                          // размеры читаем без полной декодировки (защита от «бомб»)
            try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(b))) {
                Iterator<ImageReader> it = ImageIO.getImageReaders(in);
                if (!it.hasNext()) throw bad("Не удалось прочитать изображение");
                ImageReader r = it.next();
                try { r.setInput(in, true, true); w = r.getWidth(0); h = r.getHeight(0); } finally { r.dispose(); }
            } catch (ApiException e) {
                throw e;
            } catch (Exception e) {
                throw bad("Не удалось прочитать изображение");
            }
        }
        if (w > maxDim || h > maxDim) throw bad("Изображение слишком большое: максимум " + maxDim + "×" + maxDim + " px");
        if (w == 0 || h == 0) throw bad("Некорректные размеры изображения");
        return new Detected(type, mime(type), animated);
    }
}
