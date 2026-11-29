package com.inventory.management.repository;

import com.inventory.management.enums.UserRole;
import com.inventory.management.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndIdNot(
            String email,
            Long id
    );

    long countByRoleAndActiveTrue(UserRole role);

    Optional<User> findByEmailIgnoreCase(String email);

    Optional<User> findByIdAndActiveTrue(Long id);

    @Query("""
            SELECT u
            FROM User u
            WHERE (
                :active IS NULL
                OR u.active = :active
            )
            AND (
                :keyword IS NULL
                OR :keyword = ''
                OR LOWER(u.fullName)
                    LIKE LOWER(CONCAT('%', :keyword, '%'))
                OR LOWER(u.email)
                    LIKE LOWER(CONCAT('%', :keyword, '%'))
            )
            """)
    Page<User> searchUsers(
            @Param("keyword") String keyword,
            @Param("active") Boolean active,
            Pageable pageable
    );
}