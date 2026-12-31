package net.osmic.backend.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Service;

/**
 * Письма уходят в фоне и только после коммита транзакции (см. {@link MailDispatcher}).
 * Ошибка отправки до вызывающего кода не доходит: пользователь запрашивает код повторно.
 */
@Service
public class MailService {
    private final MailDispatcher dispatcher;
    private final String from;

    public MailService(MailDispatcher dispatcher, @Value("${osmic.mail-from}") String from) {
        this.dispatcher = dispatcher;
        this.from = from;
    }

    public void sendVerificationCode(String to, String nickname, String code) {
        send(to, "OSMIC — код подтверждения", "Привет, " + nickname + "!\n\nВаш код подтверждения: " + code
                + "\nОн действует 10 минут. Если это были не вы — проигнорируйте письмо.");
    }

    public void send(String to, String subject, String text) {
        SimpleMailMessage m = new SimpleMailMessage();
        m.setFrom(from);
        m.setTo(to);
        m.setSubject(subject);
        m.setText(text);
        dispatcher.dispatch(m);
    }
}
