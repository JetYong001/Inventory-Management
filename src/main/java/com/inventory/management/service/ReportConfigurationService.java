package com.inventory.management.service;

import com.inventory.management.dto.request.ReportConfigurationRequest;
import com.inventory.management.dto.response.ReportConfigurationResponse;
import com.inventory.management.entity.ReportConfiguration;
import com.inventory.management.enums.DateRangeType;
import com.inventory.management.repository.ReportConfigurationRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class ReportConfigurationService {

    private final ReportConfigurationRepository repository;

    public ReportConfigurationService(
            ReportConfigurationRepository repository) {
        this.repository = repository;
    }

    // CREATE CONFIGURATION

    public ReportConfigurationResponse createConfiguration(
            ReportConfigurationRequest request) {

        validateRequest(request);

        ReportConfiguration configuration = new ReportConfiguration();

        updateConfigurationFields(configuration, request);

        ReportConfiguration saved =
                repository.save(configuration);

        return convertToResponse(saved);
    }

    // GET ALL CONFIGURATIONS

    @Transactional(readOnly = true)
    public List<ReportConfigurationResponse> getAllConfigurations() {

        return repository.findAll()
                .stream()
                .map(this::convertToResponse)
                .toList();
    }

    // GET CONFIGURATION BY ID

    @Transactional(readOnly = true)
    public ReportConfigurationResponse getConfigurationById(
            String configurationId) {

        ReportConfiguration configuration =
                repository.findById(configurationId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Report configuration not found: "
                                                + configurationId));

        return convertToResponse(configuration);
    }

    // UPDATE CONFIGURATION

    public ReportConfigurationResponse updateConfiguration(
            String configurationId,
            ReportConfigurationRequest request) {

        validateRequest(request);

        ReportConfiguration configuration =
                repository.findById(configurationId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Report configuration not found: "
                                                + configurationId));

        updateConfigurationFields(configuration, request);

        ReportConfiguration updated =
                repository.save(configuration);

        return convertToResponse(updated);
    }

    // DELETE CONFIGURATION

    public void deleteConfiguration(String configurationId) {

        ReportConfiguration configuration =
                repository.findById(configurationId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Report configuration not found: "
                                                + configurationId));

        repository.delete(configuration);
    }

    // VALIDATE REQUEST

    private void validateRequest(
            ReportConfigurationRequest request) {

        if (request.getDateRangeType() == DateRangeType.CUSTOM) {

            if (request.getStartDate() == null
                    || request.getEndDate() == null) {

                throw new IllegalArgumentException(
                        "Start date and end date are required for CUSTOM date range");
            }

            if (request.getStartDate().isAfter(request.getEndDate())) {

                throw new IllegalArgumentException(
                        "Start date cannot be after end date");
            }

        }

        if (request.getTopN() != null
                && request.getTopN() <= 0) {

            throw new IllegalArgumentException(
                    "Top N must be greater than zero");
        }
    }

    // UPDATE ENTITY FIELDS

    private void updateConfigurationFields(
            ReportConfiguration configuration,
            ReportConfigurationRequest request) {

        configuration.setReportName(request.getReportName());
        configuration.setReportType(request.getReportType());
        configuration.setDateRangeType(request.getDateRangeType());
        configuration.setStartDate(request.getStartDate());
        configuration.setEndDate(request.getEndDate());
        configuration.setFilterOptions(request.getFilterOptions());
        configuration.setGroupBy(request.getGroupBy());
        configuration.setSortBy(request.getSortBy());
        configuration.setSortDirection(request.getSortDirection());
        configuration.setChartType(request.getChartType());
        configuration.setTopN(request.getTopN());
    }

    // CONVERT ENTITY TO RESPONSE

    private ReportConfigurationResponse convertToResponse(
            ReportConfiguration configuration) {

        return new ReportConfigurationResponse(
                configuration.getConfigurationId(),
                configuration.getReportName(),
                configuration.getReportType(),
                configuration.getDateRangeType(),
                configuration.getStartDate(),
                configuration.getEndDate(),
                configuration.getFilterOptions(),
                configuration.getGroupBy(),
                configuration.getSortBy(),
                configuration.getSortDirection(),
                configuration.getChartType(),
                configuration.getTopN(),
                configuration.getCreatedAt(),
                configuration.getUpdatedAt()
        );
    }
}