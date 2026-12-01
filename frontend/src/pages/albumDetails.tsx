import axios from "axios";
import React, {useEffect, useMemo, useState} from "react";
import {useParams, useNavigate, useLocation} from "react-router-dom";
import {Box, Button, TextField, Autocomplete, Typography, CircularProgress, Stack, Snackbar, Alert, Grid, Card, CardMedia, Rating, FormControl, InputLabel, OutlinedInput} from "@mui/material";
import {SxProps, Theme} from "@mui/material/styles";
import {Album} from "../models/models";
import DeleteConfirmationDialog from "../utils/deleteConfirmation";
import {normalizeArtistName} from "../utils/artistName";
import AlbumService from "../services/albumService";
import ArtistService from "../services/artistService";
import {toSlug} from "../utils/slug";
import {useAuth} from "../context/authContext";

type AlbumLocationState = {
  fromSearch?: string;
  fromArtistPath?: string;
};

const AlbumDetails: React.FC = () => {
  const {artistName, albumName} = useParams<{
    artistName?: string;
    albumName?: string;
  }>();

  const location = useLocation();
  const navigate = useNavigate();
  const locationState = location.state as AlbumLocationState | null;

  // Prefer the originating list query from navigation state so returning restores its filters.
  const hasFromSearchState = !!locationState && Object.prototype.hasOwnProperty.call(locationState, "fromSearch");
  const routeArtistSlug = toSlug(artistName);
  const preservedSearch = hasFromSearchState ? locationState.fromSearch ?? "" : location.search;
  const fromArtistPath = locationState?.fromArtistPath ?? null;

  const isNew = location.pathname === "/albums/new" || location.pathname.endsWith("/albums/new");
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);

  type ArtistOption = {id: number; artistName: string; letter: string};

  const [artistOptions, setArtistOptions] = useState<ArtistOption[]>([]);
  const [artistLoading, setArtistLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [albumFetchErrorStatus, setAlbumFetchErrorStatus] = useState<number | null>(null);

  const {user} = useAuth();
  // The application uses user ID 1 as the admin account for shared catalogue edits.
  const isAdmin = user?.id === 1;

  useEffect(() => {
    setArtistLoading(true);
    ArtistService.getAll()
      .then((artists) => {
        const opts = artists.map((a) => ({
          id: a.id,
          artistName: a.artistName,
          letter: a.letter
        }));
        setArtistOptions(opts);

        if (isNew && routeArtistSlug) {
          const matchingArtist = opts.find(
            (artist) => toSlug(artist.artistName) === routeArtistSlug
          );

          if (matchingArtist) {
            setAlbum((prev) =>
              prev && prev.artist.id === 0
                ? {...prev, artist: matchingArtist}
                : prev
            );
          }
        }
      })
      .finally(() => setArtistLoading(false));
  }, [isNew, routeArtistSlug]);

  const [album, setAlbum] = useState<Album | null>(
    isNew
      ? {
          id: 0,
          albumName: "",
          releaseYear: new Date().getFullYear(),
          genre: "",
          rating: null,
          coverURL: "",
          artist: {id: 0, letter: "", artistName: ""}
        }
      : null
  );

  const selectedArtist = useMemo(
    () => artistOptions.find(o => o.id === album?.artist?.id) ?? null,
    [artistOptions, album?.artist?.id]
  );

  const sortedArtistOptions = useMemo(() => {
    return [...artistOptions].sort((a, b) => {
      const aLetter = (a.letter || "#").toUpperCase();
      const bLetter = (b.letter || "#").toUpperCase();

      if (aLetter < bLetter) return -1;
      if (aLetter > bLetter) return 1;

      const aName = normalizeArtistName(a.artistName);
      const bName = normalizeArtistName(b.artistName);

      if (aName < bName) return -1;
      if (aName > bName) return 1;

      return 0;
    });
  }, [artistOptions]);

  const lookupArtistId = album?.artist?.id ?? 0;
  const lookupAlbumName = album?.albumName?.trim() ?? "";

  useEffect(() => {
    if (!isNew || !lookupArtistId || !lookupAlbumName) return;

    let cancelled = false;

    // Debounce catalogue lookup while typing and ignore responses for an earlier selection.
    const timeoutId = window.setTimeout(async () => {
      try {
        const existingAlbum = await AlbumService.lookup(lookupArtistId, lookupAlbumName);

        if (cancelled) return;

        if (existingAlbum) {
          setAlbum((prev) =>
            prev
              ? {
                  ...prev,
                  releaseYear: existingAlbum.releaseYear,
                  releaseOrder: existingAlbum.releaseOrder,
                  genre: existingAlbum.genre ?? "",
                  coverURL: existingAlbum.coverURL ?? ""
                }
              : prev
          );

          setToast({
            open: true,
            message: "Existing album found. Details have been filled in.",
            severity: "success"
          });
        } else {
          setToast({
            open: true,
            message: "No existing album found. Enter the album details manually.",
            severity: "info"
          });
        }
      } catch (error) {
        if (!cancelled) {
          setToast({
            open: true,
            message: "Unable to check the shared album catalogue.",
            severity: "error"
          });
        }
      }
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [isNew, lookupArtistId, lookupAlbumName]);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error" | "info";
  }>({
    open: false,
    message: "",
    severity: "success"
  });

  const previewUrl = useMemo(
    () => album?.coverURL?.trim() || "/default-cover.png",
    [album?.coverURL]
  );

  useEffect(() => {
    if (isNew) return;

    const artistSlug = toSlug(artistName);
    const albumSlug = toSlug(albumName);

    if (!artistSlug || !albumSlug) {
      setAlbum(null);
      setToast({
        open: true,
        message: "Album not found.",
        severity: "error"
      });
      setLoading(false);
      return;
    }

    let cancelled = false;

    setLoading(true);

    // Route slugs identify the album while cancellation prevents stale route responses from winning.
    AlbumService.getBySlug(artistSlug, albumSlug)
      .then((data) => {
        if (cancelled) return;

        setAlbum(data);
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;

        if (axios.isAxiosError(error)) {
          setAlbumFetchErrorStatus(error.response?.status ?? null);
        }

        setAlbum(null);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [artistName, albumName, isNew]);

  const handleChange = (field: keyof Album, value: any) => {
    setAlbum((prev) => (prev ? {...prev, [field]: value} : prev));
  };

  const goBack = () => {
    // Return to the artist page when the form was opened from its album list.
    if (fromArtistPath) {
      navigate(fromArtistPath, {replace: true});
    } else if (isNew && routeArtistSlug) {
      navigate(`/artists/${routeArtistSlug}`, {replace: true});
    } else {
      const params = new URLSearchParams(preservedSearch);

      if (!hasFromSearchState && routeArtistSlug && !params.has("artist")) {
        params.set("artist", routeArtistSlug);
      }

      const nextSearch = params.toString();
      navigate({
        pathname: "/albums",
        search: nextSearch ? `?${nextSearch}` : ""
      });
    }
  };

  const isValid = async () => {
    if (!album) return false;

    // Ratings belong to the current user's collection in both create and edit flows.
    if (album.rating != null && (album.rating < 0 || album.rating > 10)) {
      setToast({
        open: true,
        message: "Rating must be between 0 and 10.",
        severity: "error"
      });
      return false;
    }

    // Non-admin edits only update a user's rating; catalogue fields are admin-only.
    if (!isNew) return true;

    if (!album.albumName.trim()) {
      setToast({
        open: true,
        message: "Album name is required.",
        severity: "error"
      });
      return false;
    }

    if (!album.artist || album.artist.id === 0) {
      setToast({
        open: true,
        message: "Artist must be selected.",
        severity: "error"
      });
      return false;
    }

    const existingAlbums = await AlbumService.getAll();

    const duplicate = existingAlbums.some(
      (a) =>
        a.artist?.id === album.artist.id &&
        a.albumName.trim().toLowerCase() === album.albumName.trim().toLowerCase() &&
        a.id !== album.id
    );

    if (duplicate) {
      setToast({
        open: true,
        message: "This artist already has an album with that name.",
        severity: "error"
      });
      return false;
    }

    return true;
  };

  const handleSave = async () => {
    if (!album) return;
    if (!(await isValid())) return;

    setSaving(true);

    // Admin edits update shared metadata before saving this user's rating.
    const request = isNew
      ? AlbumService.create(album)
      : isAdmin
      ? AlbumService.updateMetadata(album.id, album).then(() => AlbumService.update(album.id, album.rating ?? null))
      : AlbumService.update(album.id, album.rating ?? null);

    request
      .then(() => {
        setToast({
          open: true,
          message: isNew
            ? "Album created successfully!"
            : "Album saved successfully!",
          severity: "success",
        });
        setSaving(false);
        setTimeout(goBack, 1200);
      })
      .catch(() => {
        setToast({
          open: true,
          message: "Failed to save album.",
          severity: "error"
        });
        setSaving(false);
      });
  };

  const handleDelete = () => {
    if (!album) return;
    
    AlbumService
      .delete(album.id)
      .then(() => {
        setToast({
          open: true,
          message: "Album deleted successfully!",
          severity: "success"
        });
        setTimeout(goBack, 1000);
      })
      .catch(() => {
        setToast({
          open: true,
          message: "Failed to delete album.",
          severity: "error"
        });
      });
  };

  const handleToastClose = () => setToast((prev) => ({...prev, open: false}));

  if (loading)
    return (
      <Box textAlign="center" mt={5}>
        <CircularProgress size={60} thickness={4} sx={{mt: 25}}/>
          <Typography variant="body1" mt={2}>
            Loading album...
          </Typography> 
      </Box>
    );

  if (!album && albumFetchErrorStatus === 404) {
    return (
      <Box textAlign="center" mt={5}>
        <Typography variant="h6">404 - Album not found.</Typography>
      </Box>
    );
  }

  if (!album) return null;

  const readOnlyFieldSx: SxProps<Theme> = {
    "& .MuiInputBase-input": {opacity: isNew || isAdmin ? 1 : 0.5}
  };

  return (
    <Box
      sx={{
        flexGrow: 1,
        display: "flex",
        justifyContent: "center",
        px: {xs: 2, md: 3},
        mt: {xs: 2.5, md: 3}
      }}
    >
      <Grid
        container
        spacing={3}
        sx={{
          maxWidth: 780,
          alignItems: "flex-start",
          justifyContent: "center"
        }}
      >
        <Grid item xs={12} md={7}>
          <Typography variant="h5" gutterBottom sx={{ 
              mt: 5, 
              mb: 2.25, 
              fontWeight: 600 
            }}
          >
            {isNew ? "Add New Album" : "Edit Album"}
          </Typography>

          <Stack spacing={1.5}>
            <TextField
              label="Album Name"
              value={album.albumName}
              InputProps={{readOnly: !isNew && !isAdmin}}
              onChange={(e) => handleChange("albumName", e.target.value)}
              fullWidth
              size="small"
              sx={readOnlyFieldSx}
            />

            <Autocomplete
              readOnly={!isNew && !isAdmin}
              fullWidth
              size="small"
              options={sortedArtistOptions}
              groupBy={(o) => (o.letter || "").toUpperCase()}
              getOptionLabel={(o) => o.artistName ?? ""}
              isOptionEqualToValue={(o, v) => o.id === v.id}
              value={selectedArtist}
              loading={artistLoading}
              onChange={(_, newValue) => {
                handleChange(
                  "artist",
                  newValue
                    ? {
                        id: newValue.id,
                        artistName: newValue.artistName,
                        letter: newValue.letter
                      }
                    : {
                        id: 0,
                        artistName: "",
                        letter: ""
                      }
                );
              }}
              ListboxProps={{sx: {py: 0.25}}}
              renderOption={(props, option) => (
                <Box
                  component="li"
                  {...props}
                  sx={{
                    fontSize: "0.7rem",
                    minHeight: 28,
                    py: 0.3
                  }}
                >
                  {option.artistName}
                </Box>
              )}
              renderGroup={(params) => (
                <li key={params.key} style={{listStyle: "none"}}>
                  <Box
                    sx={{
                      px: 1.5,
                      py: 0.4,
                      fontSize: "0.65rem",
                      fontWeight: 600,
                      lineHeight: 1.2,
                      color: "primary.main"
                    }}
                  >
                    {params.group}
                  </Box>
                  <Box component="ul" sx={{p: 0, m: 0}}>
                    {params.children}
                  </Box>
                </li>
              )}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Artist"
                  placeholder="Search artists…"
                  fullWidth
                />
              )}
              sx={{...readOnlyFieldSx, width: "100%"}}
            />

            <TextField
              label="Release Year"
              type="number"
              value={album.releaseYear ?? ""}
              InputProps={{readOnly: !isNew && !isAdmin}}
              onChange={(e) => handleChange("releaseYear", Number(e.target.value))}
              fullWidth
              size="small"
              sx={readOnlyFieldSx} 
            />

            <TextField
              label="Genre"
              value={album.genre ?? ""}
              InputProps={{readOnly: !isNew && !isAdmin}}
              onChange={(e) => handleChange("genre", e.target.value)}
              fullWidth
              size="small"
              sx={readOnlyFieldSx}  
            />

            <FormControl fullWidth variant="outlined">
              <InputLabel shrink>Rating</InputLabel>

              <OutlinedInput
                notched
                label="Rating"
                sx={{p: 2}}
                inputComponent={() => (
                  <Rating
                    name="album-rating"
                    value={album.rating ?? null}
                    onChange={(_, newValue) => {
                      handleChange("rating", newValue);
                    }}
                    max={10}
                    precision={0.5}
                    size="large"
                    sx={{
                      fontSize: "2.5rem",
                      "& .MuiRating-iconFilled": {
                        color: "#1976d2",
                      },
                      "& .MuiRating-iconHover": {
                        color: "#1976d2",
                      }
                    }}
                  />
                )}
              />
            </FormControl>

            {isAdmin && (
              <TextField
                label="Cover URL"
                value={album.coverURL ?? ""}
                InputProps={{readOnly: !isNew && !isAdmin}}
                onChange={(e) => handleChange("coverURL", e.target.value)}
                fullWidth
                size="small"
                sx={readOnlyFieldSx}  
              />
            )}
          </Stack>

          <Stack direction="row" spacing={1.5} mt={3} flexWrap="wrap" useFlexGap>
            <Button
              variant="contained"
              color="primary"
              onClick={handleSave}
              disabled={saving}
              size="medium"
            >
              {saving
                ? "Saving..."
                : isNew
                ? "Create Album"
                : "Save Changes"}
            </Button>

            {!isNew && (
              <Button
                variant="outlined"
                color="error"
                onClick={() => setDeleteDialogOpen(true)}
                size="medium"
              >
                Delete Album
              </Button>
            )}

            <DeleteConfirmationDialog
              open={deleteDialogOpen}
              message={
                <>
                  <Typography>Are you sure you want to delete:</Typography>
                  <Typography fontWeight="bold" mt={1}>
                    {album?.artist?.artistName} - {album?.albumName}
                  </Typography>
                  <Typography mt={2} color="text.secondary">
                    This action cannot be undone.
                  </Typography>
                </>
              }
              onCancel={() => setDeleteDialogOpen(false)}
              onConfirm={() => {
                setDeleteDialogOpen(false);
                handleDelete();
              }}
            />

            <Button variant="text" onClick={goBack} size="medium">
              Cancel
            </Button>
          </Stack>
        </Grid>

        {!isNew && (
          <Grid item xs={12} md={5}>
            <Card
              sx={{
                width: "100%",
                maxWidth: 272,
                mx: "auto",
                borderRadius: 2,
                overflow: "hidden",
                boxShadow: 3,
                mt: {xs: 3, md: 10}
              }}
            >
              <CardMedia
                component="img"
                height="272"
                image={previewUrl}
                alt={album.albumName}
                sx={{objectFit: "cover"}}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/default-cover.png";
                }}
              />
            </Card>
          </Grid>
        )}
      </Grid>

      <Snackbar
        open={toast.open}
        autoHideDuration={2000}
        onClose={handleToastClose}
        anchorOrigin={{vertical: "bottom", horizontal: "center"}}
        sx={{mb: 10}}
      >
        <Alert
          onClose={handleToastClose}
          severity={toast.severity}
          variant="filled"
          sx={{width: "100%"}}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AlbumDetails;
