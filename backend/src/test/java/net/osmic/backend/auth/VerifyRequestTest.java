package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;

class VerifyRequestTest {
    private final Validator v = Validation.buildDefaultValidatorFactory().getValidator();

    @Test void passwordIsRequired() {
        assertFalse(v.validate(new Dtos.VerifyRequest("a@example.com", "123456", null)).isEmpty());
        assertFalse(v.validate(new Dtos.VerifyRequest("a@example.com", "123456", "")).isEmpty());
        assertTrue(v.validate(new Dtos.VerifyRequest("a@example.com", "123456", "StrongPass123")).isEmpty());
    }
}
