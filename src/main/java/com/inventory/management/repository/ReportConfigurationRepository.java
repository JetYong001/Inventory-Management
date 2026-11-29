package com.inventory.management.repository;

import com.inventory.management.entity.ReportConfiguration;
import com.inventory.management.enums.ReportType;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ReportConfigurationRepository
        extends JpaRepository<ReportConfiguration, String> {

    Optional<ReportConfiguration> findFirstByReportTypeAndReportName(
            ReportType reportType,
            String reportName
    );
}