import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinDate,
  MinLength,
} from 'class-validator';

export class CreateHackathonDto {
  @IsString()
  @MinLength(3)
  name: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  description?: string;

  @Type(() => Date)
  @IsDate()
  @MinDate(() => new Date(), { message: 'startsAt must be a future date' })
  startsAt: Date;

  @Type(() => Date)
  @IsDate()
  @MinDate(() => new Date(), { message: 'endsAt must be a future date' })
  endsAt: Date;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'minParticipants must be at least 1' })
  minParticipants?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'maxParticipants must be at least 1' })
  maxParticipants?: number;
}
