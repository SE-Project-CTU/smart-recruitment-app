using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SmartHire.Application.Abstractions.Persistence;
using SmartHire.Application.Abstractions.Security;
using SmartHire.Application.Abstractions.Serialization;
using SmartHire.Application.Abstractions.Storage;
using SmartHire.Infrastructure.Persistence;
using SmartHire.Infrastructure.Persistence.Json;
using SmartHire.Infrastructure.Persistence.Repositories;
using SmartHire.Infrastructure.Security;
using SmartHire.Infrastructure.Seeding;
using SmartHire.Infrastructure.Storage;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using SmartHire.Application.Abstractions.Ai;
using SmartHire.Application.Features.Ai.Commands.RefreshRecommendations;
using SmartHire.Infrastructure.Ai;

namespace SmartHire.Infrastructure;

public static class DependencyInjection {
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration) {
        var connectionString =
            configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException(
                "Connection string 'DefaultConnection' was not configured.");
        
        services.AddDbContext<SmartHireDbContext>(options =>
            options.UseNpgsql(
                    connectionString,
                    npgsql => {
                        npgsql.UseVector();
                        npgsql.MigrationsAssembly("SmartHire.Infrastructure");
                    })
                .UseSnakeCaseNamingConvention()
                .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning))
        );
        
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRoleRepository, RoleRepository>();
        services.AddScoped<IUserRoleRepository, UserRoleRepository>();
        services.AddScoped<IPasswordHasher, AspNetPasswordHasher>();
        services.AddScoped<AdminAccountSeeder>();
        services.AddScoped<CvDocumentFontSizeBackfiller>();
        services.AddScoped<IUnitOfWork, EfUnitOfWork>();
        
        services.AddSingleton<IAccessTokenGenerator, JwtAccessTokenGenerator>();
        services.Configure<FirebaseOptions>(configuration.GetSection(FirebaseOptions.SectionName));
        services.AddSingleton<IFirebaseTokenVerifier, FirebaseTokenVerifier>();
        
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddSingleton<IRefreshTokenGenerator, RefreshTokenGenerator>();
        
        services.AddScoped<IMediaFileRepository, MediaFileRepository>();
        services.AddScoped<ICompanyRepository, CompanyRepository>();
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<IIndustryCatalogRepository, IndustryCatalogRepository>();
        services.AddScoped<ILocationCatalogRepository, LocationCatalogRepository>();
        services.AddScoped<ISkillCatalogRepository, SkillCatalogRepository>();
        services.AddScoped<IJobPostingRepository, JobPostingRepository>();
        services.AddScoped<IJobBookmarkRepository, JobBookmarkRepository>();
        services.AddScoped<IJobApplicationRepository, JobApplicationRepository>();

        
        services.AddScoped<ICvTemplateRepository, CvTemplateRepository>();
        services.AddScoped<ICvRepository, CvRepository>();
        services.AddScoped<ICvVersionRepository, CvVersionRepository>();
        services.AddSingleton<ICvDocumentHasher, CvDocumentHasher>();
        services.AddScoped<IAdminDashboardRepository, AdminDashboardRepository>();
        

        services.AddScoped<IAiMatchResultRepository, AiMatchResultRepository>();
        services.AddScoped<IJobRecommendationRepository, JobRecommendationRepository>();
        services.AddScoped<ICvEmbeddingRepository, CvEmbeddingRepository>();
        services.AddScoped<IJobEmbeddingRepository, JobEmbeddingRepository>();
        services.AddScoped<IAiConversationRepository, AiConversationRepository>();

        services.Configure<GeminiOptions>(configuration.GetSection(GeminiOptions.SectionName));

        services.AddHttpClient<IGeminiAiService, GeminiAiService>();

        services.AddMemoryCache();
        services.AddSingleton<IUserStatusCache, DistributedUserStatusCache>();

        var redisHost = configuration["REDIS_HOST"];
        var redisPort = configuration["REDIS_PORT"] ?? "6379";
        var redisPassword = configuration["REDIS_PASSWORD"];

        if (!string.IsNullOrWhiteSpace(redisHost)) {
            var redisConfig = $"{redisHost}:{redisPort},abortConnect=false";
            if (!string.IsNullOrWhiteSpace(redisPassword)) {
                redisConfig += $",password={redisPassword}";
            }
            services.AddStackExchangeRedisCache(options => {
                options.Configuration = redisConfig;
                options.InstanceName = "SmartHire:";
            });
        } else {
            services.AddDistributedMemoryCache();
        }

        services.AddScoped<RefreshRecommendationsJob>();

        // --- Cloudinary ---
        services.Configure<CloudinaryOptions>(configuration.GetSection(CloudinaryOptions.SectionName));
        
        services.AddScoped<IFileStorageService, CloudinaryFileStorageService>();
        
        return services;
    }
    
    public static IServiceCollection AddJwtBearerAuthentication(
        this IServiceCollection services,
        IConfiguration configuration) {
        services.AddOptions<JwtOptions>()
            .Bind(configuration.GetSection(JwtOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        
        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer();
        
        // Configure the validator from the same validated options used to issue tokens.
        services
            .AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<IOptions<JwtOptions>>((options, jwtOptionsAccessor) => {
                var jwt = jwtOptionsAccessor.Value;
                var keyBytes = Encoding.UTF8.GetBytes(jwt.SigningKey);
                
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters {
                    ValidateIssuer = true,
                    ValidIssuer = jwt.Issuer,
                    
                    ValidateAudience = true,
                    ValidAudience = jwt.Audience,
                    
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(keyBytes),
                    
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    
                    NameClaimType = JwtRegisteredClaimNames.Name,
                    RoleClaimType = "role"
                };

                options.Events = new JwtBearerEvents {
                    OnMessageReceived = context => {
                        var accessToken = context.Request.Query["access_token"];
                        var path = context.HttpContext.Request.Path;
                        if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs")) {
                            context.Token = accessToken;
                        }
                        return Task.CompletedTask;
                    },
                    OnTokenValidated = async context => {
                        var sub = context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value
                                  ?? context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;

                        if (!Guid.TryParse(sub, out var userId)) {
                            context.Fail("Invalid user identifier in token.");
                            return;
                        }

                        var ct = context.HttpContext.RequestAborted;
                        var statusCache = context.HttpContext.RequestServices.GetRequiredService<IUserStatusCache>();
                        var status = await statusCache.GetStatusAsync(userId, ct);

                        if (status is null) {
                            var userRepo = context.HttpContext.RequestServices.GetRequiredService<IUserRepository>();
                            status = await userRepo.GetStatusByIdAsync(userId, ct);
                            if (status is not null) {
                                var ttl = status == SmartHire.Domain.Enums.UserStatus.Active
                                    ? TimeSpan.FromMinutes(2)
                                    : TimeSpan.FromMinutes(Math.Max(jwt.AccessTokenLifetimeMinutes, 15));
                                await statusCache.SetStatusAsync(userId, status.Value, ttl, ct);
                            }
                        }

                        if (status is null || status != SmartHire.Domain.Enums.UserStatus.Active) {
                            context.HttpContext.Items["AuthFailureCode"] = "ACCOUNT_LOCKED";
                            context.Fail("Tài khoản đã bị khóa hoặc vô hiệu hóa.");
                        }
                    },
                    OnChallenge = async context => {
                        if (context.HttpContext.Items["AuthFailureCode"] is "ACCOUNT_LOCKED") {
                            context.HandleResponse();
                            context.Response.StatusCode = Microsoft.AspNetCore.Http.StatusCodes.Status401Unauthorized;
                            context.Response.ContentType = "application/json; charset=utf-8";
                            await context.Response.WriteAsync(
                                """{"error":{"code":"ACCOUNT_LOCKED","message":"Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa.","details":[]}}""",
                                context.HttpContext.RequestAborted);
                        }
                    }
                };
            });
        
        services.AddAuthorization();
        
        
        return services;
    }
}