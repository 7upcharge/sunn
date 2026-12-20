# Sunn (सुन्न): a numb-hands check for delivery riders

Cold slows your hands, and the same hands work the brake. In an Institute of Aerospace Medicine study,
40 minutes at 6 °C cut finger dexterity by 25% and fist speed by 18%
([Rana & Gopal, 2010](https://indjaerospacemed.com/?view-pdf=1&embedded=true&article=ffa96816d2facf5a75d7f90b0ec51ecdaZpUCsJINr0%3D)).
Most of it came back within 10 minutes of warming up. A rider has no easy way to notice.

Sunn is a web page that measures it in under a minute with a phone camera, compares riders only with
their own warm hands, and tells three people at once when hands are slow: the rider to rest, the store
manager with a suggestion, and the customer with a polite 10-minute delay. Built for WeMakeDevs x AWS Winter Hacks, December 2026.

**It is a self-check, not a medical test, and it never says riding is safe.**

## Run it on a laptop (Node.js 22 or newer, nothing to install)

```bash
npm run dev      # full demo: http://localhost:5180/demo   rider only: http://localhost:5180
npm test
```

Customer page: `/customer?order=<order number>`. Manager page: `/manager` (local code: `local-demo`).
The glove photo needs AWS; locally, tap Yes or No. `/demo?sim=2` runs the screens with a
simulated hand, clearly labelled.

## Put it on AWS

In the AWS console choose the Mumbai region (ap-south-1), open **CloudShell**, then:

```bash
git clone https://github.com/7upcharge/sunn.git && cd sunn
sam deploy --guided --stack-name sunn --capabilities CAPABILITY_IAM
```

Choose a manager code of at least 12 characters. Answer **y** when asked about the function having no
authentication: the rider page is public on purpose. The site address is printed at the end.
To remove everything: `sam delete --stack-name sunn`.

## Where AWS fits

| Service | Job |
|---|---|
| API Gateway + Lambda | Serve the pages and the API |
| DynamoDB | Keep breaks and anonymous checks, deleted after 30 days |
| Step Functions | Wait 10 minutes, then follow up |
| Bedrock (Nova Lite) | Look for a glove in one optional photo |

More: [how it works](docs/ARCHITECTURE.md), [deep check](docs/CHECK-REPORT.md).

## Credits

Hand tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0). Fonts: Khand and Mukta (SIL Open Font License). AI coding tool used: Claude Code.
