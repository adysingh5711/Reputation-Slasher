import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { monadTestnet } from "./chain";

export const wagmiConfig = createConfig({
  chains: [monadTestnet],
  connectors: [injected()],
  transports: {
    [monadTestnet.id]: http(),
  },
  // Defers restoring a persisted wallet connection until after hydration -
  // without this, the server renders "disconnected" but the client restores
  // the previous session before React finishes hydrating, and the connect/
  // disconnect button's className mismatches (React error #418).
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
