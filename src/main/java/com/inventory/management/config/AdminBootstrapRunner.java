package com.inventory.management.config;

import com.inventory.management.entity.User;
import com.inventory.management.enums.UserRole;
import com.inventory.management.repository.UserRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class AdminBootstrapRunner implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap-admin.enabled:false}")
    private boolean enabled;

    @Value("${app.bootstrap-admin.email:}")
    private String adminEmail;

    @Value("${app.bootstrap-admin.password:}")
    private String adminPassword;

    @Value("${app.bootstrap-admin.full-name:Initial Administrator}")
    private String adminFullName;

    public AdminBootstrapRunner(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {

        // Do nothing unless explicitly enabled.
        if (!enabled) {
            return;
        }

        // Do not create another bootstrap account if an active admin exists.
        if (userRepository.countByRoleAndActiveTrue(
                UserRole.ADMIN
        ) > 0) {
            return;
        }

        if (adminEmail == null || adminEmail.isBlank()
                || adminPassword == null || adminPassword.isBlank()) {
            throw new IllegalStateException(
                    "Bootstrap admin email and password must be configured"
            );
        }

        if (adminPassword.length() < 8
                || adminPassword.length() > 72) {
            throw new IllegalStateException(
                    "Bootstrap admin password must contain 8 to 72 characters"
            );
        }

        String email = adminEmail
                .trim()
                .toLowerCase(Locale.ROOT);

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalStateException(
                    "Bootstrap admin email already exists. "
                            + "Check the existing account before continuing."
            );
        }

        User admin = new User();

        admin.setFullName(adminFullName.trim());
        admin.setEmail(email);
        admin.setPasswordHash(
                passwordEncoder.encode(adminPassword)
        );
        admin.setRole(UserRole.ADMIN);
        admin.setActive(true);

        // The first login must change the initial password.
        admin.setMustChangePassword(true);

        userRepository.save(admin);
    }
}