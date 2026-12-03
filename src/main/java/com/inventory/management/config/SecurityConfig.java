package com.inventory.management.config;

import com.inventory.management.entity.User;
import com.inventory.management.repository.UserRepository;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.nimbusds.jose.proc.SecurityContext;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;

import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;

import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.List;
import java.util.Set;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private static final String ADMIN = "ROLE_ADMIN";
    private static final String WAREHOUSE = "ROLE_WAREHOUSE_STAFF";
    private static final String SALES = "ROLE_SALES_STAFF";
    private static final String PURCHASE = "ROLE_PURCHASE_STAFF";

    private static final String[] ALL_ROLES = {
            ADMIN, WAREHOUSE, SALES, PURCHASE
    };

    private static final String[] FINANCE_ROLES = {
            ADMIN, SALES, PURCHASE
    };

    @Bean
    public UserDetailsService userDetailsService(UserRepository userRepository) {
        return email -> {
            User user = userRepository
                    .findByEmailIgnoreCase(email)
                    .orElseThrow(() -> new UsernameNotFoundException("Invalid email or password"));

            return org.springframework.security.core.userdetails.User
                    .withUsername(user.getEmail())
                    .password(user.getPasswordHash())
                    .authorities("ROLE_" + user.getRole().name())
                    .disabled(!Boolean.TRUE.equals(user.getActive()))
                    .build();
        };
    }

    @Bean
    public AuthenticationManager authenticationManager(
            UserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder
    ) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        return new ProviderManager(provider);
    }

    private SecretKey createSecretKey(String secretBase64) {
        if (secretBase64 == null || secretBase64.isBlank()) {
            throw new IllegalStateException("JWT_SECRET_BASE64 must be configured");
        }

        final byte[] keyBytes;
        try {
            keyBytes = Base64.getDecoder().decode(secretBase64);
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("JWT_SECRET_BASE64 must be valid Base64", exception);
        }

        if (keyBytes.length < 32) {
            throw new IllegalStateException("JWT secret must contain at least 32 bytes");
        }

        return new SecretKeySpec(keyBytes, "HmacSHA256");
    }

    @Bean
    public JwtEncoder jwtEncoder(
            @Value("${app.jwt.secret-base64:}") String secretBase64
    ) {
        SecretKey secretKey = createSecretKey(secretBase64);
        return new NimbusJwtEncoder(new ImmutableSecret<SecurityContext>(secretKey));
    }

    @Bean
    public JwtDecoder jwtDecoder(
            @Value("${app.jwt.secret-base64:}") String secretBase64
    ) {
        SecretKey secretKey = createSecretKey(secretBase64);
        NimbusJwtDecoder decoder = NimbusJwtDecoder
                .withSecretKey(secretKey)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();

        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("smartstock"));
        return decoder;
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();

        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>();
            List<String> roles = jwt.getClaimAsStringList("roles");

            if (roles != null) {
                roles.forEach(role ->
                        authorities.add(new SimpleGrantedAuthority(role))
                );
            }

            return authorities;
        });

        return converter;
    }

    /**
     * Roles must come from the signed JWT.
     * Non-admin users must complete their first-login password change.
     */
    private AuthorizationManager<RequestAuthorizationContext> roleAccess(String... allowedRoles) {
        Set<String> requiredRoles = Set.of(allowedRoles);

        return (authenticationSupplier, context) -> {
            Authentication authentication = authenticationSupplier.get();

            if (!(authentication instanceof JwtAuthenticationToken jwtAuth)) {
                return new AuthorizationDecision(false);
            }

            boolean isAdmin = authentication.getAuthorities().stream()
                    .anyMatch(authority ->
                            ADMIN.equals(authority.getAuthority())
                    );

            boolean passwordChanged = !Boolean.TRUE.equals(
                    jwtAuth.getToken().getClaims().get("mustChangePassword")
            );

            boolean hasRole = authentication.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .anyMatch(requiredRoles::contains);

            return new AuthorizationDecision(
                    hasRole && (isAdmin || passwordChanged)
            );
        };
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtAuthenticationConverter jwtAuthenticationConverter
    ) throws Exception {

        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())

                .authorizeHttpRequests(authorize -> authorize

                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                        // Authentication
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/change-password").authenticated()

                        // User Management: ADMIN only
                        .requestMatchers("/api/users/**").access(roleAccess(ADMIN))

                        // Products:
                        // All roles can view.
                        // ADMIN and WAREHOUSE can add.
                        // Only ADMIN can edit, deactivate or reactivate.
                        .requestMatchers(HttpMethod.GET, "/api/products", "/api/products/**")
                        .access(roleAccess(ALL_ROLES))

                        .requestMatchers(HttpMethod.POST, "/api/products")
                        .access(roleAccess(ADMIN, WAREHOUSE))

                        .requestMatchers("/api/products/**")
                        .access(roleAccess(ADMIN))

                        // Categories: all roles can view; ADMIN can manage.
                        .requestMatchers(HttpMethod.GET, "/api/categories", "/api/categories/**")
                        .access(roleAccess(ALL_ROLES))

                        .requestMatchers("/api/categories/**")
                        .access(roleAccess(ADMIN))

                        // Customers: ADMIN and SALES
                        .requestMatchers(HttpMethod.GET, "/api/customers", "/api/customers/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/customers/**")
                        .access(roleAccess(ADMIN, SALES))

                        // Suppliers: ADMIN, WAREHOUSE and PURCHASE can read.
                        // Only ADMIN and PURCHASE can manage suppliers.
                        .requestMatchers(HttpMethod.GET, "/api/suppliers", "/api/suppliers/**")
                        .access(roleAccess(ADMIN, WAREHOUSE, PURCHASE))

                        .requestMatchers("/api/suppliers/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                                // Cancel Stock Movement: any authenticated user
                                .requestMatchers(
                                        HttpMethod.POST,
                                        "/api/inventory/history/*/cancel"
                                ).authenticated()

                                // Inventory: all roles can read
                                .requestMatchers(HttpMethod.GET, "/api/inventory", "/api/inventory/**")
                                .access(roleAccess(ALL_ROLES))

                                // ADMIN and WAREHOUSE can modify other stock operations
                                .requestMatchers("/api/inventory/**")
                                .access(roleAccess(ADMIN, WAREHOUSE))

                        .requestMatchers("/api/inventory/**")
                        .access(roleAccess(ADMIN, WAREHOUSE))

                        // Purchase orders:
                        // ADMIN and PURCHASE can create and manage.
                        // WAREHOUSE can view purchase orders.
                        .requestMatchers(HttpMethod.GET, "/api/purchases", "/api/purchases/**")
                        .access(roleAccess(ADMIN, PURCHASE, WAREHOUSE))

                        .requestMatchers("/api/purchases/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        // Goods Receiving:
                        // ADMIN and WAREHOUSE can receive goods.
                        // PURCHASE can read GRN history.
                        .requestMatchers(HttpMethod.GET, "/api/grn", "/api/grn/**")
                        .access(roleAccess(ADMIN, WAREHOUSE, PURCHASE))

                        .requestMatchers("/api/grn/**")
                        .access(roleAccess(ADMIN, WAREHOUSE))

                        // Sales Orders: ADMIN and SALES
                        .requestMatchers(HttpMethod.GET, "/api/sales", "/api/sales/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/sales", "/api/sales/**")
                        .access(roleAccess(ADMIN, SALES))

                        // Sales Invoices: ADMIN and SALES
                        .requestMatchers(HttpMethod.GET, "/api/sales-invoices", "/api/sales-invoices/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/sales-invoices/**")
                        .access(roleAccess(ADMIN, SALES))

                        // Sales Returns and Customer Finance
                        .requestMatchers("/api/sales-returns/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/sales-credit-notes/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/customer-credits/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers("/api/customer-refunds/**")
                        .access(roleAccess(ADMIN, SALES))

                        // Purchase Invoices: ADMIN and PURCHASE
                        .requestMatchers(HttpMethod.GET, "/api/purchase-invoices", "/api/purchase-invoices/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers("/api/purchase-invoices/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        // Purchase Returns and Supplier Finance
                        .requestMatchers("/api/purchase-returns/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers("/api/purchase-credit-notes/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers("/api/supplier-credits/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        // Payments: each staff role can access its own invoice family.
                        .requestMatchers(HttpMethod.POST, "/api/payments/sales-invoice/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers(HttpMethod.POST, "/api/payments/purchase-invoice/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers(HttpMethod.GET, "/api/payments", "/api/payments/{paymentId}")
                        .access(roleAccess(FINANCE_ROLES))

                        .requestMatchers(HttpMethod.GET, "/api/payments/sales-invoice/**")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers(HttpMethod.GET, "/api/payments/purchase-invoice/**")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers("/api/payments/**")
                        .access(roleAccess(ADMIN,SALES,PURCHASE))

                        // Outstanding: separate customer and supplier balances.
                        .requestMatchers(HttpMethod.GET, "/api/outstanding/customers")
                        .access(roleAccess(ADMIN, SALES))

                        .requestMatchers(HttpMethod.GET, "/api/outstanding/suppliers")
                        .access(roleAccess(ADMIN, PURCHASE))

                        .requestMatchers("/api/outstanding/**")
                        .access(roleAccess(ADMIN))

                        // Reports: ADMIN only
                        .requestMatchers("/api/reports/**")
                        .access(roleAccess(ADMIN))

                        .requestMatchers("/api/generated-reports/**")
                        .access(roleAccess(ADMIN))

                        // Dashboard: all roles
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/summary")
                        .access(roleAccess(ALL_ROLES))

                        // Deny every API not explicitly allowed above.
                        .requestMatchers("/api/**").denyAll()

                        // Static frontend files
                        .requestMatchers(
                                "/",
                                "/**/*.html",
                                "/css/**",
                                "/js/**",
                                "/components/**",
                                "/images/**",
                                "/assets/**",
                                "/favicon.ico"
                        ).permitAll()

                        .anyRequest().denyAll()
                )

                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt ->
                        jwt.jwtAuthenticationConverter(jwtAuthenticationConverter)
                ));

        return http.build();
    }


    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        configuration.setAllowedOrigins(List.of(
                "https://smartstockweb.hostless.site",
                "http://localhost:8080",
                "http://127.0.0.1:8080"
        ));

        configuration.setAllowedMethods(List.of(
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS"
        ));

        configuration.setAllowedHeaders(List.of("*"));

        configuration.setAllowCredentials(false);

        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration("/**", configuration);

        return source;
    }

}