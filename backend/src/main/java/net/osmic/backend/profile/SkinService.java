package net.osmic.backend.profile;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.Duration;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class SkinService {
    static final int MAX_BYTES = 64 * 1024;
    private static final byte[] PNG_SIG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

    public record StoredSkin(byte[] png, int version) {}

    private final JdbcTemplate jdbc;
    private final RateLimiter limiter;

    public SkinService(JdbcTemplate jdbc, RateLimiter limiter) { this.jdbc = jdbc; this.limiter = limiter; }

    /**
     * Проверяет, что это настоящий PNG 64x64 или 64x32, и перекодирует его:
     * метаданные и посторонние блоки файла не сохраняются.
     */
    static byte[] normalize(byte[] bytes) { return process(bytes, 64, new int[]{64, 32}, "скина"); }

    /** Плащ: PNG ровно 64x32. */
    public static byte[] normalizeCape(byte[] bytes) { return process(bytes, 64, new int[]{32}, "плаща"); }

    private static byte[] process(byte[] bytes, int width, int[] heights, String what) {
        if (bytes == null || bytes.length == 0) throw bad("Файл пустой");
        if (bytes.length > MAX_BYTES) throw bad("Файл больше 64 КБ");
        if (bytes.length < PNG_SIG.length) throw bad("Это не PNG");
        for (int i = 0; i < PNG_SIG.length; i++) if (bytes[i] != PNG_SIG[i]) throw bad("Это не PNG");
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> it = ImageIO.getImageReadersByFormatName("png");
            if (!it.hasNext()) throw new IllegalStateException("PNG reader missing");
            ImageReader reader = it.next();
            try {
                reader.setInput(in, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);  // размеры до полной декодировки
                boolean okH = false;
                for (int hh : heights) if (hh == h) okH = true;
                if (w != width || !okH) throw bad("Размер " + what + " должен быть " + (heights.length == 2 ? "64x64 или 64x32" : "64x32"));
                BufferedImage src = reader.read(0);
                BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
                out.getGraphics().drawImage(src, 0, 0, null);
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                ImageIO.write(out, "png", baos);
                return baos.toByteArray();
            } finally {
                reader.dispose();
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw bad("Не удалось прочитать PNG");
        }
    }

    private static ApiException bad(String msg) { return new ApiException(HttpStatus.BAD_REQUEST, "invalid_skin", msg); }

    public void save(UUID account, byte[] raw, String model) {
        if (!"classic".equals(model) && !"slim".equals(model)) throw bad("Модель: classic или slim");
        limiter.check("skin:" + account, 10, Duration.ofHours(1));
        byte[] png = normalize(raw);
        jdbc.update("""
                INSERT INTO skins (account_id, png, model) VALUES (?,?,?)
                ON CONFLICT (account_id) DO UPDATE SET png=EXCLUDED.png, model=EXCLUDED.model,
                  version=skins.version+1, updated_at=now()""", account, png, model);
    }

    public void delete(UUID account) { jdbc.update("DELETE FROM skins WHERE account_id=?", account); }

    public StoredSkin find(UUID account) {
        List<StoredSkin> l = jdbc.query("SELECT png, version FROM skins WHERE account_id=?",
                (rs, i) -> new StoredSkin(rs.getBytes(1), rs.getInt(2)), account);
        return l.isEmpty() ? null : l.get(0);
    }
}
