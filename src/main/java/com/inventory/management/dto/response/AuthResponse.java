package com.inventory.management.dto.response;

import com.inventory.management.enums.UserRole;

public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresIn,
        Long userId,
        String fullName,
        String email,
        UserRole role,
        boolean mustChangePassword
) {
}