using Microsoft.Extensions.Hosting;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.Infrastructure.Services;

public class LocalFileStorageService : IFileStorageService
{
    private readonly string _webRootPath;

    public LocalFileStorageService(IHostEnvironment? hostEnvironment = null)
    {
        var contentRoot = hostEnvironment?.ContentRootPath ?? Directory.GetCurrentDirectory();
        _webRootPath = Path.Combine(contentRoot, "wwwroot");
    }

    public async Task<string> SaveFileAsync(
        Stream content,
        string fileName,
        string subFolder,
        CancellationToken cancellationToken = default)
    {
        var safeSubFolder = subFolder.Trim('/', '\\');
        var extension = Path.GetExtension(fileName).ToLowerInvariant();

        Stream streamToSave = content;
        MemoryStream? bufferedStream = null;

        try
        {
            var isImageFolder = safeSubFolder.Equals("posters", StringComparison.OrdinalIgnoreCase) ||
                                safeSubFolder.Equals("avatars", StringComparison.OrdinalIgnoreCase);
            var isEvidenceFolder = safeSubFolder.Equals("evidences", StringComparison.OrdinalIgnoreCase);

            if (isImageFolder || isEvidenceFolder)
            {
                if (!content.CanSeek)
                {
                    bufferedStream = new MemoryStream();
                    await content.CopyToAsync(bufferedStream, cancellationToken);
                    bufferedStream.Position = 0;
                    streamToSave = bufferedStream;
                }

                if (isImageFolder && !ImageSignatureValidator.IsValidPosterSignature(streamToSave, extension))
                {
                    throw new ValidationException(
                        "file",
                        "Nội dung tệp không khớp với định dạng ảnh hợp lệ (.jpg, .jpeg, .png, .webp).");
                }

                if (isEvidenceFolder && !ImageSignatureValidator.IsValidEvidenceSignature(streamToSave, extension))
                {
                    throw new ValidationException(
                        "file",
                        "Nội dung tệp minh chứng không hợp lệ. Chỉ chấp nhận ảnh (.jpg, .jpeg, .png, .webp) hoặc .pdf.");
                }
            }

            var targetDirectory = Path.Combine(_webRootPath, "uploads", safeSubFolder);
            Directory.CreateDirectory(targetDirectory);

            var uniqueFileName = $"{DateTimeOffset.UtcNow:yyyyMMddHHmmss}_{Guid.NewGuid():N}{extension}";
            var fullPath = Path.Combine(targetDirectory, uniqueFileName);

            await using var fileStream = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None);
            await streamToSave.CopyToAsync(fileStream, cancellationToken);

            return $"/uploads/{safeSubFolder.Replace('\\', '/')}/{uniqueFileName}";
        }
        finally
        {
            if (bufferedStream is not null)
            {
                await bufferedStream.DisposeAsync();
            }
        }
    }

    public async Task<byte[]?> ReadFileAsync(string relativeUrl, CancellationToken cancellationToken = default)
    {
        var trimmed = relativeUrl.TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(_webRootPath, trimmed));
        var uploadsRoot = Path.GetFullPath(Path.Combine(_webRootPath, "uploads"));
        var uploadsPrefix = uploadsRoot.EndsWith(Path.DirectorySeparatorChar)
            ? uploadsRoot
            : uploadsRoot + Path.DirectorySeparatorChar;

        if (!fullPath.StartsWith(uploadsPrefix, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
        {
            return null;
        }

        return await File.ReadAllBytesAsync(fullPath, cancellationToken);
    }
}
