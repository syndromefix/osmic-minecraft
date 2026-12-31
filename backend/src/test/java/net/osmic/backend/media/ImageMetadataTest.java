package net.osmic.backend.media;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import net.osmic.backend.common.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Файлы в resources/images созданы Pillow и ExifTool: сгенерированный узор, координаты и пометка OSMIC-SECRET
 * во всех видах метаданных, поворот 6 и лишние данные после конца файла. Настоящих фотографий среди них нет.
 */
class ImageMetadataTest {
    private static final String SECRET = "OSMIC-SECRET";

    private static byte[] file(String name) throws Exception {
        try (InputStream in = ImageMetadataTest.class.getResourceAsStream("/images/" + name)) { return in.readAllBytes(); }
    }

    private static String type(String name) { return name.substring(name.lastIndexOf('.') + 1); }

    /** Полный путь загрузки: проверка, затем очистка. */
    private static byte[] upload(byte[] b) { return ImageMetadata.strip(b, ImageSupport.validate(b, 1 << 20, 4096).type()); }

    private static String text(byte[] b) { return new String(b, StandardCharsets.ISO_8859_1); }

    private static byte[] bytes(String s) { return s.getBytes(StandardCharsets.ISO_8859_1); }

    private static byte[] join(byte[]... parts) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] p : parts) o.writeBytes(p);
        return o.toByteArray();
    }

    /** Вставляет extra в позицию at. */
    private static byte[] insert(byte[] b, int at, byte[] extra) {
        return join(Arrays.copyOf(b, at), extra, Arrays.copyOfRange(b, at, b.length));
    }

    private static int u32(byte[] b, int i, boolean le) {
        int v = (b[i] & 0xFF) << 24 | (b[i + 1] & 0xFF) << 16 | (b[i + 2] & 0xFF) << 8 | (b[i + 3] & 0xFF);
        return le ? Integer.reverseBytes(v) : v;
    }

    private static byte[] int32(int v, boolean le) {
        if (le) v = Integer.reverseBytes(v);
        return new byte[]{(byte) (v >> 24), (byte) (v >> 16), (byte) (v >> 8), (byte) v};
    }

    private static byte[] pngChunk(String name, byte[] data) {
        CRC32 c = new CRC32();
        c.update(bytes(name));
        c.update(data);
        return join(int32(data.length, false), bytes(name), data, int32((int) c.getValue(), false));
    }

    private static byte[] riffChunk(String name, byte[] data) {
        return join(bytes(name), int32(data.length, true), data, new byte[data.length & 1]);
    }

    private static List<String> pngChunks(byte[] b) {
        List<String> l = new ArrayList<>();
        for (int p = 8; p < b.length; p += 12 + u32(b, p, false)) l.add(text(b).substring(p + 4, p + 8));
        return l;
    }

    private static List<String> riffChunks(byte[] b) {
        List<String> l = new ArrayList<>();
        for (int p = 12, n; p < b.length; p += 8 + n + (n & 1)) { l.add(text(b).substring(p, p + 4)); n = u32(b, p + 4, true); }
        return l;
    }

    private static byte[] fixRiffSize(byte[] b) {
        System.arraycopy(int32(b.length - 8, true), 0, b, 4, 4);
        return b;
    }

    /** Все кадры, декодированные стандартным ImageIO (WebP он не умеет). */
    private static List<int[]> frames(byte[] b) throws Exception {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(b))) {
            ImageReader r = ImageIO.getImageReaders(in).next();
            try {
                r.setInput(in);
                List<int[]> l = new ArrayList<>();
                for (int i = 0, n = r.getNumImages(true); i < n; i++) {
                    BufferedImage im = r.read(i);
                    l.add(im.getRGB(0, 0, im.getWidth(), im.getHeight(), null, 0, im.getWidth()));
                }
                return l;
            } finally { r.dispose(); }
        }
    }

    private static void assertInvalid(byte[] b, String type) {
        ApiException e = assertThrows(ApiException.class, () -> ImageMetadata.strip(b, type));
        assertEquals("invalid_image", e.code());
        assertEquals(400, e.status().value());
    }

    // ---------- общее для всех форматов ----------
    @ParameterizedTest
    @ValueSource(strings = {"photo.jpg", "progressive.jpg", "cmyk.jpg", "still.png", "animated.png", "animated.gif", "animated.webp", "lossless.webp", "simple.webp"})
    void removesMetadataAndTrailer(String name) throws Exception {
        byte[] in = file(name);
        assertTrue(text(in).contains(SECRET), "в исходном файле должна быть пометка");
        byte[] out = upload(in);
        String s = text(out);
        for (String m : List.of(SECRET, "TRAILER", "xpacket", "Photoshop", "XMP", "8BIM")) assertFalse(s.contains(m), m);
        assertArrayEquals(out, upload(out), "повторная очистка ничего не меняет");
        assertEquals(type(name), ImageSupport.validate(out, 1 << 20, 4096).type());
    }

    @ParameterizedTest
    @ValueSource(strings = {"photo.jpg", "progressive.jpg", "still.png", "animated.png", "animated.gif"})
    void keepsPixels(String name) throws Exception {
        List<int[]> before = frames(file(name)), after = frames(upload(file(name)));
        assertFalse(before.isEmpty());
        assertEquals(before.size(), after.size());
        for (int i = 0; i < before.size(); i++) assertArrayEquals(before.get(i), after.get(i));
    }

    /** Обрыв в любом месте: понятная ошибка, а не сбой и не сохранение исходника. */
    @ParameterizedTest
    @ValueSource(strings = {"photo.jpg", "progressive.jpg", "cmyk.jpg", "still.png", "animated.png", "animated.gif", "animated.webp", "lossless.webp", "simple.webp"})
    void rejectsEveryTruncation(String name) throws Exception {
        byte[] whole = upload(file(name));
        for (int n = 0; n < whole.length; n++) assertInvalid(Arrays.copyOf(whole, n), type(name));
    }

    /** Случайная порча: либо очищенный файл, либо invalid_image; других исключений и зависаний нет. */
    @ParameterizedTest
    @ValueSource(strings = {"photo.jpg", "progressive.jpg", "cmyk.jpg", "still.png", "animated.png", "animated.gif", "animated.webp", "lossless.webp", "simple.webp"})
    void survivesCorruption(String name) throws Exception {
        byte[] src = file(name);
        Random rnd = new Random(42);
        int[] nasty = {0x00, 0x01, 0x7F, 0x80, 0xFF};
        assertTimeoutPreemptively(Duration.ofSeconds(60), () -> {
            for (int i = 0; i < 20_000; i++) {
                byte[] b = src.clone();
                for (int k = 1 + rnd.nextInt(6); k > 0; k--) {
                    int at = rnd.nextInt(rnd.nextBoolean() ? Math.min(600, b.length) : b.length);
                    int run = rnd.nextInt(4) == 0 ? 4 : 1;               // иногда портим всё 32-битное поле
                    for (int j = at; j < Math.min(b.length, at + run); j++)
                        b[j] = (byte) (rnd.nextBoolean() ? nasty[rnd.nextInt(nasty.length)] : rnd.nextInt(256));
                }
                try {
                    assertTrue(ImageMetadata.strip(b, type(name)).length <= b.length + 64);
                } catch (ApiException e) {
                    assertEquals("invalid_image", e.code());
                }
            }
        });
    }

    @Test void rejectsUnknownTypeAndGarbage() {
        assertInvalid(new byte[64], "bmp");
        for (String t : List.of("jpg", "png", "gif", "webp")) { assertInvalid(new byte[0], t); assertInvalid(new byte[64], t); }
    }

    // ---------- JPEG ----------
    private static final byte[] EXIF_ORIENTATION_6 = join(new byte[]{(byte) 0xFF, (byte) 0xE1, 0, 34}, bytes("Exif\0\0MM\0*\0\0\0\10\0\1"),
            new byte[]{1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0});

    @Test void jpegKeepsOnlyOrientationAndProfile() throws Exception {
        for (String name : List.of("photo.jpg", "progressive.jpg")) {
            String out = text(upload(file(name)));
            assertTrue(out.contains(text(EXIF_ORIENTATION_6)), name);
            assertEquals(out.indexOf("Exif"), out.lastIndexOf("Exif"));
            assertTrue(out.endsWith("\u00FF\u00D9"));
        }
        String in = text(file("photo.jpg")), out = text(upload(file("photo.jpg")));
        int a = in.indexOf("ICC_PROFILE\0") - 2, len = in.charAt(a) << 8 | in.charAt(a + 1);
        assertTrue(out.contains(in.substring(a, a + len)), "цветовой профиль сохранён целиком");
    }

    @Test void cmykJpegKeepsAdobeMarker() throws Exception {
        assertTrue(text(upload(file("cmyk.jpg"))).contains("\u00FF\u00EE\0\16Adobe"));
    }

    @Test void readsLittleEndianOrientationAndDropsUselessOnes() throws Exception {
        byte[] clean = upload(file("simple.jpg"));
        for (int o = 0; o <= 9; o++) {
            byte[] tiff = join(bytes("II*\0\10\0\0\0\1\0"), new byte[]{0x12, 1, 3, 0, 1, 0, 0, 0, (byte) o, 0, 0, 0, 0, 0, 0, 0});
            byte[] out = upload(insert(clean, 2, join(new byte[]{(byte) 0xFF, (byte) 0xE1, 0, (byte) (8 + tiff.length)}, bytes("Exif\0\0"), tiff)));
            if (o >= 2 && o <= 8) assertEquals(o, out[2 + 4 + 6 + 19], "поворот " + o);
            else assertArrayEquals(clean, out, "поворот " + o);
        }
    }

    @Test void brokenExifIsDroppedNotFatal() throws Exception {
        byte[] clean = upload(file("simple.jpg"));
        for (String tiff : List.of("", "MM", "MM\0*\u00FF\u00FF\u00FF\u00FF\0\0\0\0\0\0", "II*\0\u00FF\u00FF\u00FF\u007F\0\0\0\0\0\0", "MM\0*\0\0\0\10\u00FF\u00FF\0\0\0\0\0\0")) {
            byte[] seg = join(new byte[]{(byte) 0xFF, (byte) 0xE1, 0, (byte) (8 + tiff.length())}, bytes("Exif\0\0" + tiff));
            assertArrayEquals(clean, upload(insert(clean, 2, seg)));
        }
    }

    @Test void jpegMetadataBetweenScansIsRemoved() throws Exception {
        byte[] clean = upload(file("progressive.jpg"));
        int second = text(clean).lastIndexOf("\u00FF\u00DA");
        byte[] comment = join(new byte[]{(byte) 0xFF, (byte) 0xFE, 0, (byte) (2 + SECRET.length())}, bytes(SECRET));
        assertArrayEquals(clean, upload(insert(clean, second, comment)));
    }

    @Test void jpegRejectsBadStructure() throws Exception {
        byte[] ok = upload(file("simple.jpg"));
        assertInvalid(insert(ok, 2, new byte[]{(byte) 0xFF, (byte) 0xFE, 0, 0}), "jpg");       // длина меньше двух
        assertInvalid(insert(ok, 2, new byte[]{(byte) 0xFF, (byte) 0xFE, (byte) 0xFF, (byte) 0xFF}), "jpg");
        assertInvalid(insert(ok, 2, new byte[]{0x12}), "jpg");                                  // мусор вместо маркера
        assertInvalid(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xD9}, "jpg");  // нет изображения
        byte[] fill = new byte[100_000];
        Arrays.fill(fill, (byte) 0xFF);
        fill[1] = (byte) 0xD8;
        assertInvalid(fill, "jpg");
    }

    // ---------- PNG ----------
    @Test void pngKeepsAnimationProfileAndOrientation() throws Exception {
        assertEquals(List.of("IHDR", "acTL", "fcTL", "eXIf", "IDAT", "fcTL", "fdAT", "fcTL", "fdAT", "IEND"), pngChunks(upload(file("animated.png"))));
        byte[] still = upload(file("still.png"));
        assertTrue(pngChunks(still).contains("iCCP"));
        int exif = text(still).indexOf("eXIf");
        assertEquals(26, u32(still, exif - 4, false));
        assertEquals(6, still[exif + 4 + 19]);
    }

    @Test void pngDropsTextAndPrivateChunks() throws Exception {
        byte[] clean = upload(file("still.png")), b = clean;
        for (String c : List.of("tEXt", "zTXt", "iTXt", "tIME", "caBX", "prVt")) b = insert(b, 33, pngChunk(c, bytes(SECRET)));
        assertArrayEquals(clean, upload(b));
        assertArrayEquals(clean, upload(insert(clean, clean.length - 12, pngChunk("tEXt", bytes(SECRET)))));
    }

    @Test void pngRejectsBadStructure() throws Exception {
        byte[] ok = upload(file("still.png"));
        for (int len : new int[]{-1, Integer.MIN_VALUE, Integer.MAX_VALUE, Integer.MAX_VALUE - 11, ok.length})
            assertInvalid(insert(ok, 33, join(int32(len, false), bytes("tEXt"), new byte[4])), "png");
        assertInvalid(insert(ok, 33, pngChunk("ABCD", new byte[4])), "png");                    // неизвестный обязательный блок
        assertInvalid(insert(ok, 33, pngChunk("IHDR", new byte[13])), "png");
        assertInvalid(insert(ok, 8, pngChunk("tEXt", new byte[4])), "png");                     // IHDR должен быть первым
        assertInvalid(join(Arrays.copyOf(ok, 33), pngChunk("IEND", new byte[0])), "png");       // нет изображения
        byte[] crc = ok.clone();
        crc[29] ^= 1;
        assertInvalid(crc, "png");
    }

    // ---------- GIF ----------
    @Test void gifKeepsLoopDelaysAndTransparency() throws Exception {
        String in = text(file("animated.gif")), out = text(upload(file("animated.gif")));
        assertTrue(out.contains("!\u00FF\13NETSCAPE2.0\3\1\3\0\0"));
        for (int i = in.indexOf("!\u00F9\4"); i >= 0; i = in.indexOf("!\u00F9\4", i + 1)) assertTrue(out.contains(in.substring(i, i + 8)));
        assertFalse(out.contains("!\u00FE"));
        assertTrue(ImageSupport.validate(bytes(out), 1 << 20, 4096).animated());
    }

    @Test void gifDropsForeignExtensionsAndExtraLoopData() throws Exception {
        byte[] clean = upload(file("animated.gif"));
        String s = text(clean), app = "!\u00FF\13NETSCAPE2.0\3\1\3\0";
        byte[] dirty = bytes(s.replace(app, app + "\14" + SECRET).replaceFirst("!\u00F9", "!\1\14" + SECRET + "\0!\u0077\14" + SECRET + "\0!\u00F9"));
        assertTrue(text(dirty).contains(SECRET));
        assertArrayEquals(clean, upload(dirty));
    }

    @Test void gifRejectsBadStructure() throws Exception {
        byte[] ok = upload(file("animated.gif"));
        int gce = text(ok).indexOf("!\u00F9");
        assertInvalid(insert(ok, gce, new byte[]{0x55}), "gif");
        assertInvalid(join(Arrays.copyOf(ok, gce), new byte[]{0x3B}), "gif");                   // нет ни одного кадра
        assertInvalid(insert(ok, gce, bytes("!\u00F9\5\0\0\0\0\0\0")), "gif");
    }

    // ---------- WebP ----------
    @Test void webpFixesFlagsAndSize() throws Exception {
        for (String name : List.of("animated.webp", "lossless.webp")) {
            byte[] in = file(name), out = upload(in);
            assertEquals(out.length - 8, u32(out, 4, true));
            assertTrue((in[20] & 0x04) != 0);
            assertEquals(in[20] & ~0x04, out[20], "снят только признак XMP: поворот остаётся в EXIF");
            assertArrayEquals(Arrays.copyOfRange(in, 21, 30), Arrays.copyOfRange(out, 21, 30));
            int exif = text(out).indexOf("EXIF");
            assertEquals(26, u32(out, exif + 4, true));
            assertEquals(6, out[exif + 8 + 19]);
        }
        assertEquals(List.of("VP8X", "ICCP", "ANIM", "ANMF", "ANMF", "ANMF", "EXIF"), riffChunks(upload(file("animated.webp"))));
        assertEquals(List.of("VP8X", "ICCP", "VP8L", "EXIF"), riffChunks(upload(file("lossless.webp"))));
        assertEquals(List.of("VP8 "), riffChunks(upload(file("simple.webp"))));
    }

    @Test void webpWithoutOrientationLosesExifCompletely() throws Exception {
        byte[] b = upload(file("lossless.webp"));
        b[text(b).indexOf("EXIF") + 8 + 19] = 1;
        byte[] out = upload(b);
        assertEquals(List.of("VP8X", "ICCP", "VP8L"), riffChunks(out));
        assertEquals(0, out[20] & 0x0C);
        assertEquals(out.length - 8, u32(out, 4, true));
    }

    @Test void webpDropsUnknownChunksEverywhere() throws Exception {
        byte[] simple = upload(file("simple.webp"));
        assertArrayEquals(simple, upload(fixRiffSize(join(simple, riffChunk("EXIF", bytes(SECRET)), riffChunk("zzzz", bytes(SECRET + "!"))))));

        byte[] anim = upload(file("animated.webp"));                                            // посторонний блок внутри кадра
        int at = text(anim).indexOf("ANMF"), size = u32(anim, at + 4, true);
        byte[] dirty = insert(anim, at + 8 + size + (size & 1), riffChunk("zzzz", bytes(SECRET)));
        System.arraycopy(int32(size + (size & 1) + 8 + SECRET.length(), true), 0, dirty, at + 4, 4);
        byte[] out = upload(fixRiffSize(dirty));
        assertFalse(text(out).contains(SECRET));
        assertEquals(riffChunks(anim), riffChunks(out));
    }

    @Test void webpRejectsBadStructure() throws Exception {
        byte[] ok = upload(file("lossless.webp"));
        for (int size : new int[]{-1, Integer.MIN_VALUE, Integer.MAX_VALUE, Integer.MAX_VALUE - 7, ok.length}) {
            byte[] b = ok.clone();
            System.arraycopy(int32(size, true), 0, b, 34, 4);                                   // размер блока ICCP
            assertInvalid(b, "webp");
            b = ok.clone();
            System.arraycopy(int32(size, true), 0, b, 4, 4);                                    // размер всего файла
            assertInvalid(b, "webp");
        }
        assertInvalid(fixRiffSize(Arrays.copyOf(ok, 30)), "webp");                              // только заголовок
        assertInvalid(fixRiffSize(join(ok, riffChunk("VP8X", new byte[10]))), "webp");
    }
}
