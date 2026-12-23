import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { StaffGatewayGuard } from './staff.gateway.guard.js';

/** Import after the authentication module (it reads `request.user`) and before authorization. */
@Module({ providers: [{ provide: APP_GUARD, useClass: StaffGatewayGuard }] })
export class StaffGatewayModule {}
