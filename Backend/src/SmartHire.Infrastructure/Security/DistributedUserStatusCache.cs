using Microsoft.Extensions.Caching.Distributed;
using SmartHire.Application.Abstractions.Security;
using SmartHire.Domain.Enums;

namespace SmartHire.Infrastructure.Security;

public sealed class DistributedUserStatusCache : IUserStatusCache {
    private readonly IDistributedCache _cache;

    public DistributedUserStatusCache(IDistributedCache cache) {
        _cache = cache;
    }

    private static string GetCacheKey(Guid userId) => $"auth:user-status:{userId:N}";

    public async Task SetStatusAsync(
        Guid userId,
        UserStatus status,
        TimeSpan ttl,
        CancellationToken cancellationToken = default) {
        var options = new DistributedCacheEntryOptions {
            AbsoluteExpirationRelativeToNow = ttl
        };
        await _cache.SetStringAsync(GetCacheKey(userId), status.ToString(), options, cancellationToken);
    }

    public async Task<UserStatus?> GetStatusAsync(
        Guid userId,
        CancellationToken cancellationToken = default) {
        var raw = await _cache.GetStringAsync(GetCacheKey(userId), cancellationToken);
        if (string.IsNullOrWhiteSpace(raw)) {
            return null;
        }
        return Enum.TryParse<UserStatus>(raw, ignoreCase: true, out var status)
            ? status
            : null;
    }

    public Task InvalidateAsync(Guid userId, CancellationToken cancellationToken = default) {
        return _cache.RemoveAsync(GetCacheKey(userId), cancellationToken);
    }
}
