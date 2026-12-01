package com.example.AlbumRepo.Config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class CorsConfig {
    @Bean
    public WebMvcConfigurer corsConfigurer() {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                        // Credentialed requests use an explicit origin allow-list instead of a wildcard.
                        .allowedOrigins("http://localhost:3000", "https://albumrepo-frontend.onrender.com", "https://albumrepo-readonly.onrender.com")
                        // Match the API operations and CSRF header used by the browser client.
                        .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                        .allowedHeaders("*")
                        // Let approved frontend origins send the OAuth session cookie.
                        .allowCredentials(true);
            }
        };
    }
}
