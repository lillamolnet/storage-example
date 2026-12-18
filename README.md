# storage-example

A small app for trying [lilla molnet](https://lillamolnet.se) with a database and object storage together. You upload an image with a caption. The file goes to a private bucket, and a row with the caption, file name and size goes to Postgres. The page lists the rows and shows each image through a link that works for five minutes.

Node 22, Express, `pg` and the AWS SDK. No build step.

## Deploy it on lilla molnet

It needs one app, one database and one bucket, which is what an account has during the beta. Start by **forking this repository** to your own GitHub account. Then use the web or the command line.

### In the web

1. **Apps → New App.** Install the lilla molnet GitHub app if you haven't, also if you signed in with GitHub: on GitHub, choose *Only select repositories* and pick your fork. Back on New App, pick the fork, keep the name or choose your own, and create the app.
2. **The app's Settings tab:** keep the health check on HTTP, set the path to `/health`, and click *Update App Settings*. The new version then only takes traffic once it reaches both the database and the bucket.
3. **Databases → New Database.** On the database's page, under **Apps**, choose your app and connect it. The app gets `DATABASE_URL`.
4. **Object Storage → New Bucket.** Name it, for example, `images`. When it is ready, connect it to your app under **Apps** on its page. The app gets the five variables it reads for storage.
5. **The app's Environment variables tab**, optional: add `UPLOAD_PASSWORD`, marked as secret, so that not everyone who finds the address can upload and delete. Pick a password you will remember: a secret can't be shown again.
6. **Deployments → Deploy**, and open the app's address when it is live.

### From the command line

You need the [`lillamolnet` CLI](https://github.com/lillamolnet/cli), signed in.

```sh
lillamolnet apps create --repo <you>/storage-example --health-check-path /health --yes
lillamolnet databases create images --connect <app> --yes
lillamolnet buckets create my-images --wait --yes
lillamolnet buckets connect my-images <app> --yes
openssl rand -base64 18 | lillamolnet env set <app> UPLOAD_PASSWORD --yes
lillamolnet deploy <app> --wait
```

`<app>` is the app's subdomain, `storage-example` unless you give `--subdomain`. The connection URL and the password never show up in your terminal. The password is secret, so you can't read it back: pipe your own with `printf %s 'your password'` instead if you want to remember it.

The table is created when the app starts, so there is no separate migration step.

## Variables

| Variable | From | Used for |
|---|---|---|
| `PORT` | lilla molnet | The port the app listens on. 4000 if not set |
| `DATABASE_URL` | connecting the database | Postgres |
| `BUCKET_NAME` | connecting the bucket | Which bucket to use |
| `AWS_ENDPOINT_URL_S3` | connecting the bucket | The storage endpoint. The AWS SDK reads it by itself |
| `AWS_REGION` | connecting the bucket | The region, read by the SDK |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | connecting the bucket | The app's key for the bucket, read by the SDK |
| `UPLOAD_PASSWORD` | you, optional | When set, uploading and deleting asks for this password |
| `MAX_IMAGES` | you, optional | How many images the gallery takes. 100 if not set |

Nothing in the code is specific to lilla molnet. The same variables work against any S3-compatible storage and any Postgres.

## How it works

- **Upload** (`POST /images`): the file is checked by its first bytes, not by what the browser says, so only JPEG, PNG, GIF and WebP get through, at most 5 MB. SVG is not accepted, since it can carry scripts. The file is written to the bucket first and the row after it, and the file is removed again if the row can't be saved.
- **Viewing**: the bucket is private. Each image gets a presigned URL, valid for five minutes, and the browser fetches it directly from the storage.
- **Delete** (`POST /images/:id/delete`): removes the file and then the row. Running it again after a failure is safe.
- **`/health`** answers 200 when a query against the database and a listing of at most one object in the bucket both succeed within three seconds, and 503 otherwise, with the reason in JSON. It lists rather than calling `HeadBucket`, which some S3-compatible providers refuse for a key that may only work with objects.
- **Shutdown**: on `SIGTERM` the app finishes the requests in flight and closes its database connections.

Without `UPLOAD_PASSWORD`, anyone who has the address can upload and delete. Set it if the app is reachable by others.

## Run it locally

```sh
npm install
createdb storage_example_dev
DATABASE_URL=postgres://localhost/storage_example_dev \
BUCKET_NAME=... AWS_ENDPOINT_URL_S3=... AWS_REGION=... \
AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... \
npm start
```

`npm test` runs the tests, which need neither a database nor a bucket.

## License

MIT
