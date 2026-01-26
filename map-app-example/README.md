# Map App Example

This standalone HTML page demonstrates how to connect to your Supabase
project, fetch a random location from the `v03.device_message_akor` table, and
display the result on a Leaflet map. It is intended as a minimal integration
example for movingobject.co.

## Highlights

- Collects the Supabase project URL and API key/token at runtime (the URL is
  saved in local storage for convenience; the key is not stored).
- Validates the connection before enabling map interaction.
- Uses Supabase range queries to pick a random row with both latitude and longitude.
- Renders the location on a Leaflet map using OpenStreetMap tiles.0

## Running the example

1. Open `index.html` directly in your browser **or** start a static file server
   in this directory, for example:

   ```bash
   python -m http.server 8000 --directory map-app-example
   ```

   Serving over HTTP is still recommended for local development, but the page
   also runs when opened from the filesystem because it no longer uses ES module
   imports.

2. Open the app in your browser (e.g. http://localhost:8000/index.html).

3. Enter your Supabase project URL (usually `https://<project>.supabase.co`) and
   a token with read access to `v03.device_message_akor`. The public anon key
   works if the table is readable by the `anon` role.

4. Click **Connect**, then **Fetch random location**. The map centers on the
   selected coordinates and displays a marker.

## Security guidance

- Never embed service-role or other privileged keys in production client-side
  code. This demo prompts for credentials at runtime so you can experiment
  safely.
- Consider enabling Row Level Security (RLS) policies that allow the anon role
  to read only the columns needed for the map.

## Customisation ideas

- Add filters (device ID, time window) before requesting a location.
- Show the most recent message instead of a random one by ordering on a timestamp.
- Persist multiple markers to visualise history or trajectories.
