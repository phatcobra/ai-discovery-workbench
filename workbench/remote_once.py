"""One temporary offline-only session for an explicitly chosen Tailscale phone."""
import argparse
import time

import viewer


class ObservedUI(viewer.UI):
    """Report each connection milestone once, without storing request data."""
    def log_request(self,code="-",size="-"):
        if self.path=="/" and code==200:
            self.server.reached.add("Page delivered")
        elif self.path=="/api/pair":
            self.server.reached.add("Phone paired" if code==200 else "Pairing denied")
        elif self.path=="/api/state" and code==200:
            self.server.reached.add("Dashboard data delivered")


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("phone",help="Confirmed phone Tailscale IPv4 address")
    cli.add_argument("--pair-minutes",choices=(5,15),type=int,default=5)
    cli.add_argument("--approved-domain",help="Only after approving public certificate logging for this exact Tailscale hostname.")
    args=cli.parse_args()
    try:
        state=viewer.phone.start(None,False,ObservedUI,device=args.phone,approved_domain=args.approved_domain)
        server=viewer.phone.server
        with viewer.phone.guard:
            if not viewer.phone.secret:
                viewer.phone.expires+=(args.pair_minutes-5)*60
        print(state["url"],state["fingerprint"],flush=True)
        logged=set()
        while viewer.phone.active(server):
            for event in sorted(server.reached.copy()-logged):
                print(event,flush=True)
                logged.add(event)
            time.sleep(0.5)
        # Allow the final response and any started offline job to finish.
        time.sleep(1)
        while viewer.runner.status()["state"]=="running":
            time.sleep(1)
    finally:
        viewer.phone.close()


if __name__=="__main__":
    main()

