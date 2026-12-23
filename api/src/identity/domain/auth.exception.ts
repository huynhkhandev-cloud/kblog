import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';

/** Error bodies carry a stable `code` so clients can branch without parsing prose. */
export const auth_conflict = (code: string, message: string) => new ConflictException({ code, message });
export const auth_forbidden = (code: string, message: string) => new ForbiddenException({ code, message });
export const auth_unauthorized = (code: string, message: string) => new UnauthorizedException({ code, message });
