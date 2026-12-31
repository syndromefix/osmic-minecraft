package net.osmic.backend.auth;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Отправляет письма в своём ограниченном пуле, чтобы медленный SMTP не занимал ни потоки запросов, ни соединения с БД.
 * Очередь переполнена — письмо отбрасывается с записью в лог. Адреса, коды и тексты писем в лог не пишутся.
 */
@Component
public class MailDispatcher {
    private static final Logger log = LoggerFactory.getLogger(MailDispatcher.class);
    // Зависший SMTP держит поток до ~15 с (таймауты в application.yml), поэтому полная очередь
    // разбирается примерно за 6 минут: быстрее, чем истекает код из письма (10 минут).
    private static final int THREADS = 4, QUEUE = 100;
    // Меньше 10 с, которые docker stop даёт контейнеру до SIGKILL.
    private static final Duration SHUTDOWN_WAIT = Duration.ofSeconds(5);

    private final JavaMailSender sender;
    private final ThreadPoolExecutor pool;
    private final Duration shutdownWait;

    @Autowired
    public MailDispatcher(JavaMailSender sender) { this(sender, THREADS, QUEUE, SHUTDOWN_WAIT); }

    MailDispatcher(JavaMailSender sender, int threads, int queue, Duration shutdownWait) {
        this.sender = sender;
        this.shutdownWait = shutdownWait;
        AtomicInteger n = new AtomicInteger();
        this.pool = new ThreadPoolExecutor(threads, threads, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(queue), r -> {
            Thread t = new Thread(r, "mail-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        });
        pool.allowCoreThreadTimeOut(true);
    }

    /** В транзакции — после коммита (откат ничего не отправит), без неё — сразу. Не блокирует и не бросает исключений SMTP. */
    void dispatch(SimpleMailMessage message) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isSynchronizationActive()) {
            enqueue(message);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            // Соединение с БД здесь ещё занято, поэтому только передаём письмо в пул.
            @Override public void afterCommit() { enqueue(message); }
        });
    }

    private void enqueue(SimpleMailMessage message) {
        try {
            pool.execute(() -> deliver(message));
        } catch (RejectedExecutionException e) {
            // Транзакция уже закоммичена: ошибка ответа ввела бы пользователя в заблуждение.
            log.error("Mail dropped: {} (queued: {})",
                    pool.isShutdown() ? "dispatcher is shutting down" : "queue is full", pool.getQueue().size());
        }
    }

    private void deliver(SimpleMailMessage message) {
        try {
            sender.send(message);
        } catch (Exception e) {
            log.error("Mail send failed: {}", describe(e));
        }
    }

    /** Цепочка классов исключений. Текст — только у сетевых ошибок: ответ SMTP-сервера может содержать адрес или часть письма. */
    static String describe(Throwable e) {
        StringBuilder sb = new StringBuilder();
        for (int depth = 0; e != null && depth < 8; depth++) {
            if (depth > 0) sb.append(" <- ");
            sb.append(e.getClass().getSimpleName());
            if (e instanceof IOException) sb.append(" (").append(e.getMessage()).append(')');
            Throwable next = e.getCause();
            // Ошибки отдельных писем Spring хранит не в cause.
            if (next == null && e instanceof MailSendException m && m.getMessageExceptions().length > 0) next = m.getMessageExceptions()[0];
            e = next;
        }
        return sb.toString();
    }

    @PreDestroy
    void shutdown() {
        pool.shutdown();
        try {
            if (pool.awaitTermination(shutdownWait.toMillis(), TimeUnit.MILLISECONDS)) return;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        int sending = pool.getActiveCount();
        int dropped = pool.shutdownNow().size();
        log.warn("Mail shutdown: {} queued dropped, {} interrupted while sending", dropped, sending);
    }
}
