package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class HashingTest {
    @Test void sha256IsStable() {
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", Hashing.sha256Hex("abc"));
    }
    @Test void hmacDependsOnSecret() {
        assertNotEquals(Hashing.hmacHex("a", "123456"), Hashing.hmacHex("b", "123456"));
    }
    @Test void constantTimeEquals() {
        assertTrue(Hashing.constantTimeEquals("x", "x"));
        assertFalse(Hashing.constantTimeEquals("x", "y"));
    }
}
