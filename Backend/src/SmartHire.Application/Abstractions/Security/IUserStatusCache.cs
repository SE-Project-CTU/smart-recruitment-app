using SmartHire.Domain.Enums;

namespace SmartHire.Application.Abstractions.Security;

public interface IUserStatusCache {
    Task SetStatusAsync(Guid userId, UserStatus status, TimeSpan ttl, CancellationToken cancellationToken = default);
    Task<UserStatus?> GetStatusAsync(Guid userId, CancellationToken cancellationToken = default);
    Task InvalidateAsync(Guid userId, CancellationToken cancellationToken = default);
}
