
package com.inventory.management.repository;

import com.inventory.management.entity.GeneratedReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GeneratedReportRepository
        extends JpaRepository<GeneratedReport, Long> {

    List<GeneratedReport> findAllByOrderByGeneratedAtDesc();
}
