using FluentAssertions;
using StudentEvent.Application.Services;

namespace StudentEvent.Tests;

public class GpsHaversineTests
{
    // Sample campus hall coordinates (Ho Chi Minh City)
    private const double HallLat = 10.776889;
    private const double HallLon = 106.700806;

    [Fact]
    public void Student_At_Exact_Venue_Coordinates_Should_Have_Zero_Distance_And_Be_Valid()
    {
        var valid = GpsDistanceCalculator.IsWithinRadius(
            HallLat,
            HallLon,
            HallLat,
            HallLon,
            allowedRadiusMeters: 100,
            out var distance);

        valid.Should().BeTrue();
        distance.Should().BeApproximately(0.0, 0.01);
    }

    [Fact]
    public void Student_Inside_Allowed_Radius_Should_Pass_Gps_Check()
    {
        // ~45 meters north of hall (~0.0004 degrees latitude)
        var studentLat = HallLat + 0.0004;
        var studentLon = HallLon;

        var valid = GpsDistanceCalculator.IsWithinRadius(
            studentLat,
            studentLon,
            HallLat,
            HallLon,
            allowedRadiusMeters: 100,
            out var distance);

        valid.Should().BeTrue();
        distance.Should().BeInRange(35, 55);
    }

    [Fact]
    public void Student_Outside_Allowed_Radius_Should_Fail_Gps_Check()
    {
        // ~445 meters north of hall (~0.004 degrees latitude)
        var studentLat = HallLat + 0.004;
        var studentLon = HallLon;

        var valid = GpsDistanceCalculator.IsWithinRadius(
            studentLat,
            studentLon,
            HallLat,
            HallLon,
            allowedRadiusMeters: 150,
            out var distance);

        valid.Should().BeFalse();
        distance.Should().BeGreaterThan(400);
    }
}
