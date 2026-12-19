using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace StudentEvent.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPhase1To6Schema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UX_registrations_ticket_code",
                table: "registrations");

            migrationBuilder.AlterColumn<string>(
                name: "TicketCode",
                table: "registrations",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(64)",
                oldMaxLength: 64);

            migrationBuilder.AddColumn<bool>(
                name: "Reminder1hSent",
                table: "events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "Reminder24hSent",
                table: "events",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<double>(
                name: "CheckOutLatitude",
                table: "check_ins",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "CheckOutLongitude",
                table: "check_ins",
                type: "double precision",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "refresh_tokens",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Token = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    RevokedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ReplacedByToken = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_refresh_tokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_refresh_tokens_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "UX_registrations_ticket_code",
                table: "registrations",
                column: "TicketCode",
                unique: true,
                filter: "\"TicketCode\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_refresh_tokens_user_expires",
                table: "refresh_tokens",
                columns: new[] { "UserId", "ExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "UX_refresh_tokens_token",
                table: "refresh_tokens",
                column: "Token",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "refresh_tokens");

            migrationBuilder.DropIndex(
                name: "UX_registrations_ticket_code",
                table: "registrations");

            migrationBuilder.DropColumn(
                name: "Reminder1hSent",
                table: "events");

            migrationBuilder.DropColumn(
                name: "Reminder24hSent",
                table: "events");

            migrationBuilder.DropColumn(
                name: "CheckOutLatitude",
                table: "check_ins");

            migrationBuilder.DropColumn(
                name: "CheckOutLongitude",
                table: "check_ins");

            migrationBuilder.AlterColumn<string>(
                name: "TicketCode",
                table: "registrations",
                type: "character varying(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "character varying(64)",
                oldMaxLength: 64,
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "UX_registrations_ticket_code",
                table: "registrations",
                column: "TicketCode",
                unique: true);
        }
    }
}
