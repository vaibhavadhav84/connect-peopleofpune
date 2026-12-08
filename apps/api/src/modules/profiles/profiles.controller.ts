import { Body, Controller, Get, Inject, Patch, Put, Res, UseGuards } from "@nestjs/common";
import { onboardingInput, profilePatch } from "@people-of-pune/contracts";
import type { ServerResponse } from "node:http";
import type { ZodType } from "zod";
import { memberError } from "../../platform/errors.js";
import { MemberId, VerifiedMember } from "../identity/identity.js";
import { ProfilesService } from "./profiles.service.js";

function parse<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw memberError(400, "INVALID_INPUT", "Check the profile fields and try again.");
  return result.data;
}

@Controller("api/v1")
@UseGuards(VerifiedMember)
export class ProfilesController {
  constructor(@Inject(ProfilesService) private readonly profiles: ProfilesService) {}

  @Get("me")
  getMe(@MemberId() id: string) { return this.profiles.getMe(id); }

  @Get("avatars")
  avatars(@MemberId() id: string) { return this.profiles.avatars(id); }

  @Put("me/onboarding")
  async onboard(@MemberId() id: string, @Body() body: unknown, @Res({ passthrough: true }) res: ServerResponse) {
    const result = await this.profiles.onboard(id, parse(onboardingInput, body));
    res.statusCode = result.created ? 201 : 200;
    return result.profile;
  }

  @Patch("me/profile")
  update(@MemberId() id: string, @Body() body: unknown) {
    return this.profiles.update(id, parse(profilePatch, body));
  }
}
