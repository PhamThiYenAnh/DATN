using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StudentEvent.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddVipGuestsAndPerEventPermissions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SeatLabel",
                table: "registrations",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Tier",
                table: "registrations",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "Standard");

            migrationBuilder.AddColumn<int>(
                name: "ManagerPermissions",
                table: "events",
                type: "integer",
                nullable: false,
                defaultValue: 63);

            migrationBuilder.AddColumn<int>(
                name: "VipCapacity",
                table: "events",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "event_staff_assignments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EventId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    RoleLabel = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Permissions = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    AssignedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_event_staff_assignments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_event_staff_assignments_events_EventId",
                        column: x => x.EventId,
                        principalTable: "events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_event_staff_assignments_users_AssignedByUserId",
                        column: x => x.AssignedByUserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_event_staff_assignments_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "event_vip_guests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EventId = table.Column<Guid>(type: "uuid", nullable: false),
                    FullName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    TitleOrOrganization = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    PhoneNumber = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: true),
                    SeatLabel = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    ReceptionNote = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    TicketCode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false, defaultValue: "Invited"),
                    CheckInTime = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    CheckOutTime = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    VerifiedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_event_vip_guests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_event_vip_guests_events_EventId",
                        column: x => x.EventId,
                        principalTable: "events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_event_vip_guests_users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_event_vip_guests_users_VerifiedByUserId",
                        column: x => x.VerifiedByUserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_events_vip_capacity",
                table: "events",
                sql: "\"VipCapacity\" >= 0");

            migrationBuilder.CreateIndex(
                name: "IX_event_staff_assignments_AssignedByUserId",
                table: "event_staff_assignments",
                column: "AssignedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_event_staff_assignments_user_id",
                table: "event_staff_assignments",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "UX_event_staff_assignments_event_user",
                table: "event_staff_assignments",
                columns: new[] { "EventId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_event_vip_guests_CreatedByUserId",
                table: "event_vip_guests",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_event_vip_guests_event_status",
                table: "event_vip_guests",
                columns: new[] { "EventId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_event_vip_guests_VerifiedByUserId",
                table: "event_vip_guests",
                column: "VerifiedByUserId");

            migrationBuilder.CreateIndex(
                name: "UX_event_vip_guests_ticket_code",
                table: "event_vip_guests",
                column: "TicketCode",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "event_staff_assignments");

            migrationBuilder.DropTable(
                name: "event_vip_guests");

            migrationBuilder.DropCheckConstraint(
                name: "CK_events_vip_capacity",
                table: "events");

            migrationBuilder.DropColumn(
                name: "SeatLabel",
                table: "registrations");

            migrationBuilder.DropColumn(
                name: "Tier",
                table: "registrations");

            migrationBuilder.DropColumn(
                name: "ManagerPermissions",
                table: "events");

            migrationBuilder.DropColumn(
                name: "VipCapacity",
                table: "events");
        }
    }
}
