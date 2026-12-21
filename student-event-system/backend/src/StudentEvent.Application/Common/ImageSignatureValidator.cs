namespace StudentEvent.Application.Common;

public static class ImageSignatureValidator
{
    private static readonly byte[] PngSignature = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
    private static readonly byte[] JpegSignature = { 0xFF, 0xD8, 0xFF };
    private static readonly byte[] RiffSignature = { 0x52, 0x49, 0x46, 0x46 }; // "RIFF"
    private static readonly byte[] WebpSignature = { 0x57, 0x45, 0x42, 0x50 }; // "WEBP"
    private static readonly byte[] PdfSignature = { 0x25, 0x50, 0x44, 0x46, 0x2D }; // "%PDF-"

    /// <summary>
    /// Validates actual magic bytes at the start of an image stream against the claimed extension
    /// (.jpg, .jpeg, .png, .webp) and resets the stream position when seekable.
    /// </summary>
    public static bool IsValidPosterSignature(Stream stream, string fileExtension) =>
        ValidateSignature(stream, fileExtension, allowPdf: false);

    /// <summary>
    /// Validates actual magic bytes for absence appeal evidence files
    /// (.jpg, .jpeg, .png, .webp, .pdf) and resets the stream position when seekable.
    /// </summary>
    public static bool IsValidEvidenceSignature(Stream stream, string fileExtension) =>
        ValidateSignature(stream, fileExtension, allowPdf: true);

    private static bool ValidateSignature(Stream stream, string fileExtension, bool allowPdf)
    {
        if (stream is null || !stream.CanRead)
        {
            return false;
        }

        var ext = fileExtension.ToLowerInvariant();
        var originalPosition = stream.CanSeek ? stream.Position : 0;

        try
        {
            Span<byte> header = stackalloc byte[12];
            var totalRead = 0;
            while (totalRead < header.Length)
            {
                var bytesRead = stream.Read(header[totalRead..]);
                if (bytesRead == 0)
                {
                    break;
                }

                totalRead += bytesRead;
            }

            return ext switch
            {
                ".jpg" or ".jpeg" => totalRead >= 3 && header[..3].SequenceEqual(JpegSignature),
                ".png" => totalRead >= 8 && header[..8].SequenceEqual(PngSignature),
                ".webp" => totalRead >= 12
                           && header[..4].SequenceEqual(RiffSignature)
                           && header.Slice(8, 4).SequenceEqual(WebpSignature),
                ".pdf" when allowPdf => totalRead >= 5 && header[..5].SequenceEqual(PdfSignature),
                _ => false
            };
        }
        finally
        {
            if (stream.CanSeek)
            {
                stream.Position = originalPosition;
            }
        }
    }
}
