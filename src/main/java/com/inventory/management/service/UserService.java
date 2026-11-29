package com.inventory.management.service;

import com.inventory.management.dto.request.UserCreateRequest;
import com.inventory.management.dto.request.UserUpdateRequest;
import com.inventory.management.dto.response.UserResponse;
import com.inventory.management.entity.User;
import com.inventory.management.enums.UserRole;
import com.inventory.management.exception.DuplicateUserException;
import com.inventory.management.exception.UserNotFoundException;
import com.inventory.management.repository.UserRepository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
@Transactional
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // CREATE USER

    public UserResponse createUser(UserCreateRequest request) {

        String email = normalizeEmail(request.getEmail());

        if (!request.getPassword().equals(
                request.getConfirmPassword()
        )) {
            throw new IllegalArgumentException(
                    "Password and confirm password do not match"
            );
        }

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateUserException(
                    "Email already exists: " + email
            );
        }

        User user = new User();

        user.setFullName(request.getFullName().trim());
        user.setEmail(email);
        user.setPasswordHash(
                passwordEncoder.encode(request.getPassword())
        );
        user.setRole(request.getRole());
        user.setActive(true);
        user.setMustChangePassword(true);

        return convertToResponse(userRepository.save(user));
    }

    // READ / SEARCH USERS

    @Transactional(readOnly = true)
    public Page<UserResponse> getUsers(
            String keyword,
            Boolean active,
            int page,
            int size
    ) {
        if (page < 0) {
            throw new IllegalArgumentException(
                    "Page cannot be negative"
            );
        }

        if (size < 1 || size > 100) {
            throw new IllegalArgumentException(
                    "Page size must be between 1 and 100"
            );
        }

        Pageable pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Direction.ASC, "fullName")
        );

        String searchKeyword =
                keyword == null ? "" : keyword.trim();

        return userRepository.searchUsers(
                searchKeyword,
                active,
                pageable
        ).map(this::convertToResponse);
    }

    // READ USER BY ID

    @Transactional(readOnly = true)
    public UserResponse getUserById(Long id) {
        return convertToResponse(findUserById(id));
    }

    // UPDATE USER PROFILE

    public UserResponse updateUser(
            Long id,
            UserUpdateRequest request
    ) {
        User user = findUserById(id);

        String newEmail = normalizeEmail(request.getEmail());

        if (userRepository.existsByEmailIgnoreCaseAndIdNot(
                newEmail,
                id
        )) {
            throw new DuplicateUserException(
                    "Email already exists: " + newEmail
            );
        }

        // Do not demote the last active administrator.
        if (Boolean.TRUE.equals(user.getActive())
                && user.getRole() == UserRole.ADMIN
                && request.getRole() != UserRole.ADMIN
                && userRepository.countByRoleAndActiveTrue(
                UserRole.ADMIN
        ) <= 1) {

            throw new IllegalArgumentException(
                    "Cannot change the role of the last active admin"
            );
        }

        user.setFullName(request.getFullName().trim());
        user.setEmail(newEmail);
        user.setRole(request.getRole());

        return convertToResponse(userRepository.save(user));
    }

    // DEACTIVATE USER (SOFT DELETE)

    public void deactivateUser(Long id) {

        User user = findUserById(id);

        if (Boolean.FALSE.equals(user.getActive())) {
            throw new IllegalArgumentException(
                    "User is already inactive"
            );
        }

        // Keep at least one active administrator.
        if (user.getRole() == UserRole.ADMIN
                && userRepository.countByRoleAndActiveTrue(
                UserRole.ADMIN
        ) <= 1) {

            throw new IllegalArgumentException(
                    "Cannot deactivate the last active admin"
            );
        }

        user.setActive(false);
        userRepository.save(user);
    }

    // REACTIVATE USER

    public UserResponse reactivateUser(Long id) {

        User user = findUserById(id);

        if (Boolean.TRUE.equals(user.getActive())) {
            throw new IllegalArgumentException(
                    "User is already active"
            );
        }

        user.setActive(true);

        return convertToResponse(userRepository.save(user));
    }

    // FIND USER OR THROW ERROR

    private User findUserById(Long id) {

        if (id == null || id <= 0) {
            throw new IllegalArgumentException(
                    "Valid user ID is required"
            );
        }

        return userRepository.findById(id)
                .orElseThrow(() -> new UserNotFoundException(
                        "User not found with ID: " + id
                ));
    }

    // NORMALIZE EMAIL

    private String normalizeEmail(String email) {

        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException(
                    "Email is required"
            );
        }

        return email.trim().toLowerCase(Locale.ROOT);
    }

    // ENTITY TO RESPONSE DTO

    private UserResponse convertToResponse(User user) {

        UserResponse response = new UserResponse();

        response.setId(user.getId());
        response.setFullName(user.getFullName());
        response.setEmail(user.getEmail());
        response.setRole(user.getRole());
        response.setActive(user.getActive());
        response.setMustChangePassword(
                user.getMustChangePassword()
        );
        response.setCreatedAt(user.getCreatedAt());

        return response;
    }
}