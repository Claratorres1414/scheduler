import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Matches, IsEnum, IsISO8601, IsOptional } from 'class-validator';
import { ResourceType } from '../generated/prisma/enums';

export class ResourceDto {
  id: string;
  @ApiProperty({ enum: ResourceType })
  type: ResourceType;
  name: string;
  description: string | null;
  capacity: number | null;
  location: string | null;
}

export class ListResourcesQueryDto {
  @ApiPropertyOptional({ enum: ResourceType })
  @IsOptional()
  @IsEnum(ResourceType)
  type?: ResourceType;
}

export class DayQueryDto {
  /**
   * Day in America/Sao_Paulo
   * @example "2026-12-09"
   */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'date must be a valid date' })
  date: string;
}
