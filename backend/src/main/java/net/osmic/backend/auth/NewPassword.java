package net.osmic.backend.auth;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.nio.charset.StandardCharsets;

/**
 * Правило для НОВЫХ паролей: от 8 символов и не больше 72 байт в UTF-8. bcrypt учитывает только первые 72 байта,
 * а новые версии Spring Security более длинный пароль отказываются кодировать.
 * Не ставить на вход и проверку текущего пароля: у старых аккаунтов пароль может быть длиннее 72 байт.
 */
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = NewPassword.Rule.class)
public @interface NewPassword {
    String message() default "Недопустимый пароль";   // заменяется точной причиной из Rule.problem
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};

    class Rule implements ConstraintValidator<NewPassword, String> {
        static final int MIN_CHARS = 8, MAX_BYTES = 72;
        static final String TOO_SHORT = "Пароль слишком короткий: нужно не меньше 8 символов";
        static final String TOO_LONG = "Пароль слишком длинный: не больше 72 байт (72 латинских символа или 36 русских букв)";

        /** Текст ошибки или null, если пароль подходит. */
        static String problem(String p) {
            if (p == null || p.length() < MIN_CHARS) return TOO_SHORT;
            return p.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES ? TOO_LONG : null;
        }

        @Override
        public boolean isValid(String p, ConstraintValidatorContext ctx) {
            if (p == null) return true;   // пустое значение проверяет @NotBlank
            String problem = problem(p);
            if (problem == null) return true;
            ctx.disableDefaultConstraintViolation();
            ctx.buildConstraintViolationWithTemplate(problem).addConstraintViolation();
            return false;
        }
    }
}
