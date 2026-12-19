using StudentEvent.Application.Common;

namespace StudentEvent.Infrastructure.Services;

public class LocalFileStorageService : IFileStorageService
{
    private readonly string _webRootPath;

    public LocalFileStorageService()
    {
        _webRootPath = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
    }

    public async Task<string> SaveFileAsync(
        Stream content,
        string fileName,
        string subFolder,
        CancellationToken cancellationToken = default)
    {
        var safeSubFolder = subFolder.Trim('/', '\\');
        var targetDirectory = Path.Combine(_webRootPath, "uploads", safeSubFolder);
        Directory.CreateDirectory(targetDirectory);

        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        var uniqueFileName = $"{DateTimeOffset.UtcNow:yyyyMMddHHmmss}_{Guid.NewGuid():N}{extension}";
        var fullPath = Path.Combine(targetDirectory, uniqueFileName);

        await using var fileStream = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(fileStream, cancellationToken);

        return $"/uploads/{safeSubFolder.Replace('\\', '/')}/{uniqueFileName}";
    }

    public async Task<byte[]?> ReadFileAsync(string relativeUrl, CancellationToken cancellationToken = default)
    {
        var trimmed = relativeUrl.TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_webRootPath, trimmed));
        var uploadsRoot = Path.GetFullPath(Path.Combine(_webRootPath, "uploads"));

        if (!fullPath.StartsWith(uploadsRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
        {
            return null;
        }

        return await File.ReadAllBytesAsync(fullPath, cancellationToken);
    }
}
