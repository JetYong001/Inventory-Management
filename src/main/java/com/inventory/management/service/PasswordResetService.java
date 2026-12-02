
package com.inventory.management.service;

import com.inventory.management.dto.request.ResetPasswordRequest;
import com.inventory.management.entity.User;
import com.inventory.management.repository.UserRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PasswordResetService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final Map<String, OtpEntry> otpStorage =
            new ConcurrentHashMap<>();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;
    private final String mailFrom;

    private final long otpExpiryMillis;
    private final long resendCooldownMillis;
    private final int maxAttempts;

    public PasswordResetService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JavaMailSender mailSender,
            @Value("${app.mail.from:}") String mailFrom,
            @Value("${app.password-reset.otp-expiry-minutes:5}")
            long expiryMinutes,
            @Value("${app.password-reset.resend-cooldown-seconds:60}")
            long cooldownSeconds,
            @Value("${app.password-reset.max-attempts:5}")
            int maxAttempts
    ) {

        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;

        this.otpExpiryMillis = expiryMinutes * 60_000L;
        this.resendCooldownMillis = cooldownSeconds * 1_000L;
        this.maxAttempts = maxAttempts;
    }


    /* ========================================
       SEND OTP
    ======================================== */

    public synchronized void sendOtp(String rawEmail) {

        String email = normalizeEmail(rawEmail);

        long now = System.currentTimeMillis();

        removeExpiredEntries(now);

        User user = userRepository
                .findByEmailIgnoreCase(email)
                .filter(u -> Boolean.TRUE.equals(u.getActive()))
                .orElse(null);

        // Do not reveal whether an account exists.
        if (user == null) {
            return;
        }

        OtpEntry existing = otpStorage.get(email);

        // Respect resend cooldown.
        if (
                existing != null &&
                        now < existing.resendAfter
        ) {
            return;
        }

        String otp = String.format(
                "%06d",
                RANDOM.nextInt(1_000_000)
        );

        // Store the raw SHA-256 bytes, never the plaintext OTP.
        byte[] otpHash = hashOtp(email, otp);

        OtpEntry entry = new OtpEntry(
                otpHash,
                now + otpExpiryMillis,
                now + resendCooldownMillis
        );

        otpStorage.put(email, entry);

        try {

            sendEmail(
                    user.getEmail(),
                    otp
            );

        } catch (Exception exception) {

            otpStorage.remove(email);

            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Unable to send OTP email. Please try again later."
            );
        }
    }


    /* ========================================
       VERIFY OTP AND RESET PASSWORD
    ======================================== */

    @Transactional
    public synchronized void resetPassword(
            ResetPasswordRequest request
    ) {

        String email = normalizeEmail(
                request.getEmail()
        );

        if (!request.getNewPassword().equals(
                request.getConfirmPassword()
        )) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password and confirmation do not match"
            );
        }

        long now = System.currentTimeMillis();

        OtpEntry entry = otpStorage.get(email);

        if (entry == null) {
            throw invalidOtp();
        }

        // Expiration check.
        if (now > entry.expiresAt) {

            otpStorage.remove(email);

            throw invalidOtp();
        }

        // Maximum verification attempts.
        if (entry.attempts >= maxAttempts) {

            otpStorage.remove(email);

            throw invalidOtp();
        }

        /*
         * IMPORTANT FIX:
         *
         * Both values must be byte arrays containing
         * the original SHA-256 digest.
         *
         * Do not convert the digest into Arrays.toString().
         */

        byte[] submittedHash = hashOtp(
                email,
                request.getOtp()
        );

        boolean otpMatches = MessageDigest.isEqual(
                entry.otpHash,
                submittedHash
        );

        if (!otpMatches) {

            entry.attempts++;

            if (entry.attempts >= maxAttempts) {
                otpStorage.remove(email);
            }

            throw invalidOtp();
        }

        // OTP is correct. Verify account status.
        User user = userRepository
                .findByEmailIgnoreCase(email)
                .filter(u -> Boolean.TRUE.equals(u.getActive()))
                .orElseThrow(() -> {

                    otpStorage.remove(email);

                    return invalidOtp();
                });

        // Update password using the existing encoder.
        user.setPasswordHash(
                passwordEncoder.encode(
                        request.getNewPassword()
                )
        );

        user.setMustChangePassword(false);

        userRepository.save(user);

        // OTP is single-use.
        otpStorage.remove(email);
    }


    /* ========================================
       SEND GMAIL
    ======================================== */

    private void sendEmail(
            String email,
            String otp
    ) {

        SimpleMailMessage message =
                new SimpleMailMessage();

        if (
                mailFrom != null &&
                        !mailFrom.isBlank()
        ) {
            message.setFrom(mailFrom);
        }

        message.setTo(email);

        message.setSubject(
                "SmartStock - Password Reset OTP"
        );

        message.setText(
                "Hello,\n\n" +
                        "We received a request to reset your SmartStock password.\n\n" +
                        "Your verification code is:\n\n" +
                        otp +
                        "\n\nThis code expires in 5 minutes.\n" +
                        "You can only use this code once.\n\n" +
                        "If you did not request this password reset, " +
                        "please ignore this email.\n\n" +
                        "SmartStock Team"
        );

        mailSender.send(message);
    }


    /* ========================================
       HASH OTP
    ======================================== */

    private byte[] hashOtp(
            String email,
            String otp
    ) {

        try {

            MessageDigest digest =
                    MessageDigest.getInstance("SHA-256");

            byte[] input = (
                    email + ":" + otp
            ).getBytes(StandardCharsets.UTF_8);

            return digest.digest(input);

        } catch (Exception exception) {

            throw new IllegalStateException(
                    "Unable to process OTP",
                    exception
            );
        }
    }


    /* ========================================
       REMOVE EXPIRED OTP
    ======================================== */

    private void removeExpiredEntries(long now) {

        otpStorage.entrySet().removeIf(
                item -> now > item.getValue().expiresAt
        );
    }


    /* ========================================
       NORMALIZE EMAIL
    ======================================== */

    private String normalizeEmail(String email) {

        if (email == null || email.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Email is required"
            );
        }

        return email.trim().toLowerCase(Locale.ROOT);
    }


    /* ========================================
       INVALID OTP RESPONSE
    ======================================== */

    private ResponseStatusException invalidOtp() {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid or expired OTP"
        );
    }


    /* ========================================
       OTP STORAGE
    ======================================== */

    private static class OtpEntry {

        private final byte[] otpHash;

        private final long expiresAt;

        private final long resendAfter;

        private int attempts;

        private OtpEntry(
                byte[] otpHash,
                long expiresAt,
                long resendAfter
        ) {

            this.otpHash = otpHash;
            this.expiresAt = expiresAt;
            this.resendAfter = resendAfter;
            this.attempts = 0;
        }
    }
}
