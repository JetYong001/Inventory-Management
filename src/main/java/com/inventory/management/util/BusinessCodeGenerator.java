package com.inventory.management.util;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
public class BusinessCodeGenerator {

    private final JdbcTemplate jdbcTemplate;

    public BusinessCodeGenerator(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public String nextCode(String sequenceName, String prefix) {

        if (sequenceName == null || sequenceName.isBlank()) {
            throw new IllegalArgumentException(
                    "Sequence name is required"
            );
        }

        if (prefix == null || prefix.isBlank()) {
            throw new IllegalArgumentException(
                    "Prefix is required"
            );
        }

        int updatedRows = jdbcTemplate.update(
                """
                UPDATE business_code_sequences
                SET current_value = current_value + 1
                WHERE sequence_name = ?
                """,
                sequenceName
        );

        if (updatedRows != 1) {
            throw new IllegalStateException(
                    "Business code sequence not found: " + sequenceName
            );
        }

        Long currentValue = jdbcTemplate.queryForObject(
                """
                SELECT current_value
                FROM business_code_sequences
                WHERE sequence_name = ?
                """,
                Long.class,
                sequenceName
        );

        if (currentValue == null || currentValue <= 0) {
            throw new IllegalStateException(
                    "Invalid business code sequence: " + sequenceName
            );
        }

        return prefix + String.format("%03d", currentValue);
    }
}