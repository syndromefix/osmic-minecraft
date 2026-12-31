package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class MailDispatcherTest {
    private static final String CODE = "481516", TO = "player@example.com";

    /** Настоящий механизм транзакций Spring без базы. */
    private static class FakeTx extends AbstractPlatformTransactionManager {
        volatile boolean connectionHeld;
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object tx, TransactionDefinition d) { connectionHeld = true; }
        @Override protected void doCommit(DefaultTransactionStatus s) {}
        @Override protected void doRollback(DefaultTransactionStatus s) {}
        @Override protected void doCleanupAfterCompletion(Object tx) { connectionHeld = false; }
    }

    private final FakeTx txManager = new FakeTx();
    private final TransactionTemplate tx = new TransactionTemplate(txManager);
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final List<SimpleMailMessage> sent = new CopyOnWriteArrayList<>();
    private final CountDownLatch smtp = new CountDownLatch(1);
    private final ListAppender<ILoggingEvent> logs = new ListAppender<>();
    private final Logger logger = (Logger) LoggerFactory.getLogger(MailDispatcher.class);
    private MailDispatcher dispatcher;

    @BeforeEach void captureLogs() { logs.start(); logger.addAppender(logs); }

    @AfterEach void cleanup() {
        smtp.countDown();
        if (dispatcher != null) dispatcher.shutdown();
        logger.detachAppender(logs);
    }

    private MailService service(int threads, int queue, Duration wait) {
        dispatcher = new MailDispatcher(sender, threads, queue, wait);
        return new MailService(dispatcher, "no-reply@example.com");
    }

    private void recordSends() {
        doAnswer(i -> sent.add(i.getArgument(0))).when(sender).send(any(SimpleMailMessage.class));
    }

    /** Отправка «висит», пока тест не отпустит smtp. */
    private CountDownLatch hangSends() {
        CountDownLatch started = new CountDownLatch(1);
        doAnswer(i -> { started.countDown(); smtp.await(); return sent.add(i.getArgument(0)); })
                .when(sender).send(any(SimpleMailMessage.class));
        return started;
    }

    private String logText() {
        StringBuilder sb = new StringBuilder();
        for (ILoggingEvent e : List.copyOf(logs.list)) {
            sb.append(e.getFormattedMessage()).append('\n');
            assertNull(e.getThrowableProxy(), "стек исключения может содержать ответ SMTP-сервера");
        }
        return sb.toString();
    }

    @Test void sendsOnlyAfterCommit() {
        recordSends();
        MailService mail = service(1, 10, Duration.ofSeconds(5));
        tx.executeWithoutResult(s -> {
            mail.sendVerificationCode(TO, "Player", CODE);
            verify(sender, after(200).never()).send(any(SimpleMailMessage.class));
        });
        verify(sender, timeout(5000)).send(any(SimpleMailMessage.class));
        dispatcher.shutdown();
        assertEquals(1, sent.size());
        assertArrayEquals(new String[]{TO}, sent.get(0).getTo());
        assertTrue(sent.get(0).getText().contains(CODE));
    }

    @Test void hungSmtpDoesNotHoldTransaction() throws Exception {
        CountDownLatch started = hangSends();
        MailService mail = service(1, 10, Duration.ofSeconds(5));
        assertTimeoutPreemptively(Duration.ofSeconds(5),
                () -> tx.executeWithoutResult(s -> mail.send(TO, "s", "t")));
        assertFalse(txManager.connectionHeld);
        assertTrue(started.await(5, TimeUnit.SECONDS));
        assertTrue(sent.isEmpty());
    }

    @Test void rollbackSendsNothing() {
        recordSends();
        MailService mail = service(1, 10, Duration.ofSeconds(5));
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(s -> {
            mail.send(TO, "s", "t");
            throw new IllegalStateException("rollback");
        }));
        dispatcher.shutdown();
        assertTrue(sent.isEmpty());
    }

    @Test void withoutTransactionSendsStraightAwayOffTheCallerThread() throws Exception {
        CountDownLatch started = hangSends();
        MailService mail = service(1, 10, Duration.ofSeconds(5));
        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> mail.send(TO, "s", "t"));
        assertTrue(started.await(5, TimeUnit.SECONDS));
    }

    @Test void fullQueueDropsAndLogsWithoutFailingTheCaller() throws Exception {
        CountDownLatch started = hangSends();
        MailService mail = service(1, 1, Duration.ofSeconds(5));
        mail.send(TO, "s", "1");
        assertTrue(started.await(5, TimeUnit.SECONDS));
        mail.send(TO, "s", "2");
        assertDoesNotThrow(() -> tx.executeWithoutResult(s -> mail.sendVerificationCode(TO, "Player", CODE)));
        assertTrue(logText().contains("queue is full"), logText());
        assertFalse(logText().contains(CODE));
        assertFalse(logText().contains(TO));

        smtp.countDown();
        dispatcher.shutdown();
        assertEquals(List.of("1", "2"), sent.stream().map(SimpleMailMessage::getText).toList());
    }

    @Test void failedSendIsLoggedWithoutMessageDetailsAndWorkerSurvives() {
        doThrow(new MailSendException(Map.of(new Object(), new IllegalStateException("550 " + TO + " " + CODE))))
                .doAnswer(i -> sent.add(i.getArgument(0))).when(sender).send(any(SimpleMailMessage.class));
        MailService mail = service(1, 10, Duration.ofSeconds(5));
        mail.sendVerificationCode(TO, "Player", CODE);
        mail.send(TO, "s", "second");
        dispatcher.shutdown();
        assertEquals(1, sent.size());
        assertTrue(logText().contains("Mail send failed: MailSendException <- IllegalStateException"), logText());
        assertFalse(logText().contains(CODE));
        assertFalse(logText().contains(TO));
    }

    @Test void networkErrorKeepsItsReason() {
        assertEquals("MailSendException <- SocketTimeoutException (Read timed out)",
                MailDispatcher.describe(new MailSendException("x", new SocketTimeoutException("Read timed out"))));
    }

    @Test void shutdownIsBoundedAndReportsLostMail() throws Exception {
        CountDownLatch started = hangSends();
        MailService mail = service(1, 10, Duration.ofMillis(100));
        mail.send(TO, "s", "1");
        assertTrue(started.await(5, TimeUnit.SECONDS));
        mail.send(TO, "s", "2");
        assertTimeoutPreemptively(Duration.ofSeconds(5), dispatcher::shutdown);
        assertTrue(logText().contains("1 queued dropped, 1 interrupted"), logText());
        mail.send(TO, "s", "3");
        assertTrue(logText().contains("shutting down"), logText());
        assertTrue(sent.isEmpty());
    }
}
