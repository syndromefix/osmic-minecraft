package net.osmic.backend.auth;

import net.osmic.backend.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);
    private final JavaMailSender sender;
    private final String from;

    public MailService(JavaMailSender sender, @Value("${osmic.mail-from}") String from) {
        this.sender = sender;
        this.from = from;
    }

    public void sendVerificationCode(String to, String nickname, String code) {
        SimpleMailMessage m = new SimpleMailMessage();
        m.setFrom(from);
        m.setTo(to);
        m.setSubject("OSMIC — код подтверждения");
        m.setText("Привет, " + nickname + "!\n\nВаш код подтверждения: " + code
                + "\nОн действует 10 минут. Если это были не вы — проигнорируйте письмо.");
        try {
            sender.send(m);
        } catch (Exception e) {
            log.error("Mail send failed", e);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "mail_unavailable",
                    "Не удалось отправить письмо. Попробуйте позже.");
        }
    }

    public void send(String to, String subject, String text) {
        SimpleMailMessage m = new SimpleMailMessage();
        m.setFrom(from);
        m.setTo(to);
        m.setSubject(subject);
        m.setText(text);
        try {
            sender.send(m);
        } catch (Exception e) {
            log.error("Mail send failed", e);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "mail_unavailable", "Не удалось отправить письмо. Попробуйте позже.");
        }
    }
}
