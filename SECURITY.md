# Security policy

## Reporting a vulnerability

If you find a way to harm Bidean or the people who use it, please do not open an issue, which
anybody can read. Write to **kaixo@bidean.eus** with:

- what the problem is, and where: an address of the site, an endpoint of the API or a file of this
  repository;
- the steps that show it;
- what you think it would let someone do.

Bidean is one person's project, kept in their spare time, so an answer may take a few days. Please
keep what you found to yourself until it is fixed.

## What is supported

The latest release only, which is the one running at [bidean.eus](https://bidean.eus). A fix goes
into a new release, and the server moves to it on its own within a quarter of an hour or so of its
images being published.

## Trying things out

The whole of Bidean runs on your own machine: `make up` starts it with the real feeds, and
`make e2e-up` with WireMock standing in for them (see [Getting Started](README.md#getting-started),
and `make` for every task). Please try there anything that could disturb the site or its visitors,
and do not flood bidean.eus with requests: it is one small server.
