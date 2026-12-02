
package com.inventory.management.controller;

import com.inventory.management.dto.request.ForgotPasswordRequest;
import com.inventory.management.dto.request.ResetPasswordRequest;
import com.inventory.management.service.PasswordResetService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class PasswordResetController {

    private final PasswordResetService passwordResetService;

    public PasswordResetController(
            PasswordResetService passwordResetService
    ) {
        this.passwordResetService = passwordResetService;
    }

    // =====================================================
    // FORGOT PASSWORD - SEND OTP
    // =====================================================

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {

        passwordResetService.sendOtp(request.getEmail());

        return ResponseEntity.ok(
                Map.of(
                        "message",
                        "If the account exists, a verification code has been sent."
                )
        );
    }

    // =====================================================
    // RESET PASSWORD - VERIFY OTP
    // =====================================================

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request
    ) {

        passwordResetService.resetPassword(request);

        return ResponseEntity.ok(
                Map.of(
                        "message",
                        "Password reset successfully. You can now log in."
                )
        );
    }
}
