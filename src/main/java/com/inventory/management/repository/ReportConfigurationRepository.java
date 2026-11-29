package com.inventory.management.repository;

import com.inventory.management.entity.ReportConfiguration;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ReportConfigurationRepository
        extends JpaRepository<ReportConfiguration, String> {

}