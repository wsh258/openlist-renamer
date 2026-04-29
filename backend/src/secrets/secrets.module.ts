import { Global, Module } from "@nestjs/common";
import { SecretService } from "./secrets.service";

@Global()
@Module({
  providers: [SecretService],
  exports: [SecretService]
})
export class SecretsModule {}
