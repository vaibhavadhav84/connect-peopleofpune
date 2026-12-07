import {
  type BeforeApplicationShutdown, Controller, Get, Header, HttpException,
  HttpStatus, Inject, Injectable,
} from "@nestjs/common";
import { liveness, ready, unavailable, type Liveness, type Readiness } from "@people-of-pune/contracts";
import { setTimeout } from "node:timers/promises";

@Injectable()
export class HealthState implements BeforeApplicationShutdown {
  draining = false;

  async beforeApplicationShutdown(signal?: string): Promise<void> {
    this.draining = true;
    // Give the local ingress a chance to observe the failed readiness probe.
    if (signal) await setTimeout(1500);
  }
}

@Controller("health")
export class HealthController {
  constructor(@Inject(HealthState) private readonly state: HealthState) {}

  @Get("live")
  @Header("Cache-Control", "no-store")
  live(): Liveness {
    return liveness.parse({ status: "ok" });
  }

  @Get("ready")
  @Header("Cache-Control", "no-store")
  readiness(): Readiness {
    if (this.state.draining) {
      throw new HttpException(unavailable.parse({ status: "unavailable" }), HttpStatus.SERVICE_UNAVAILABLE);
    }
    return ready.parse({ status: "ready" });
  }
}
