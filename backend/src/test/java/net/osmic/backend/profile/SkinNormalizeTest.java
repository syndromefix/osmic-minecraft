package net.osmic.backend.profile;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import net.osmic.backend.common.ApiException;
import org.junit.jupiter.api.Test;

class SkinNormalizeTest {
    private static byte[] png(int w, int h) throws Exception {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(img, "png", o);
        return o.toByteArray();
    }

    @Test void accepts64x64() throws Exception { assertNotNull(SkinService.normalize(png(64, 64))); }
    @Test void accepts64x32() throws Exception { assertNotNull(SkinService.normalize(png(64, 32))); }
    @Test void rejectsWrongSize() { assertThrows(ApiException.class, () -> SkinService.normalize(png(32, 32))); }
    @Test void rejectsNonPng() { assertThrows(ApiException.class, () -> SkinService.normalize("hello world not png".getBytes())); }
    @Test void rejectsEmpty() { assertThrows(ApiException.class, () -> SkinService.normalize(new byte[0])); }
}
