package net.osmic.backend.media;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import net.osmic.backend.common.ApiException;
import org.junit.jupiter.api.Test;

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
}
