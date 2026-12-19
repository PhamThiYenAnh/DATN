namespace StudentEvent.Application.Services;

public static class GpsDistanceCalculator
{
    private const double EarthRadiusMeters = 6_371_000.0;

    /// <summary>
    /// Calculates the great-circle distance in meters between two WGS-84 coordinates using the Haversine formula.
    /// </summary>
    public static double CalculateDistanceMeters(
        double lat1,
        double lon1,
        double lat2,
        double lon2)
    {
        var dLat = DegreesToRadians(lat2 - lat1);
        var dLon = DegreesToRadians(lon2 - lon1);

        var rLat1 = DegreesToRadians(lat1);
        var rLat2 = DegreesToRadians(lat2);

        var sinHalfLat = Math.Sin(dLat / 2.0);
        var sinHalfLon = Math.Sin(dLon / 2.0);

        var a = sinHalfLat * sinHalfLat +
                Math.Cos(rLat1) * Math.Cos(rLat2) * sinHalfLon * sinHalfLon;

        var c = 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        return EarthRadiusMeters * c;
    }

    public static bool IsWithinRadius(
        double studentLat,
        double studentLon,
        double venueLat,
        double venueLon,
        int allowedRadiusMeters,
        out double distanceMeters)
    {
        distanceMeters = CalculateDistanceMeters(studentLat, studentLon, venueLat, venueLon);
        return distanceMeters <= allowedRadiusMeters;
    }

    private static double DegreesToRadians(double degrees) => degrees * (Math.PI / 180.0);
}
