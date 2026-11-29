
package com.inventory.management.repository;

import com.inventory.management.entity.Customer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CustomerRepository extends JpaRepository<Customer, Long> {

    boolean existsByCustomerCode(String customerCode);

    @Query(
            value = "SELECT * FROM customers WHERE id = :id FOR UPDATE",
            nativeQuery = true
    )
    Optional<Customer> findByIdForUpdate(@Param("id") Long id);
}
