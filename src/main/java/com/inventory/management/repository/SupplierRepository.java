
package com.inventory.management.repository;

import com.inventory.management.entity.Supplier;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {

    boolean existsBySupplierCode(String supplierCode);

    @Query(
            value = "SELECT * FROM suppliers WHERE id = :id FOR UPDATE",
            nativeQuery = true
    )
    Optional<Supplier> findByIdForUpdate(@Param("id") Long id);
}
