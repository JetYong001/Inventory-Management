package com.inventory.management.controller;

import com.inventory.management.dto.request.AuthRequest;
import com.inventory.management.dto.request.ChangePasswordRequest;
import com.inventory.management.dto.response.AuthResponse;
import com.inventory.management.service.AuthService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    // LOGIN

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody AuthRequest request
    ) {
        return ResponseEntity.ok(
                authService.login(request)
        );
    }

    // CHANGE PASSWORD

    @PostMapping("/change-password")
    public ResponseEntity<AuthResponse> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication
    ) {
        AuthResponse response = authService.changePassword(
                authentication.getName(),
                request
        );

        return ResponseEntity.ok(response);
    }
}