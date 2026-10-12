import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { UpdateProfileDto } from './profile.dto';
import { ProfileService } from './profile.service';

/** The signed-in person's goals and daily targets. */
@Controller('profile')
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  get(@UserId() userId: string) {
    return this.profile.get(userId);
  }

  @Patch()
  update(@UserId() userId: string, @Body() body: UpdateProfileDto) {
    return this.profile.update(userId, body);
  }
}
