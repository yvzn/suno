using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Azure.Functions.Worker;

namespace suno;

public class Geocoding(ILogger<Directions> logger)
{
	private static readonly string azureMapsApiKey = Environment.GetEnvironmentVariable("AZURE_MAPS_API_KEY") ?? throw new Exception("AZURE_MAPS_API_KEY not set");

	private static readonly string azureMapsBaseUrl = Environment.GetEnvironmentVariable("AZURE_MAPS_BASE_URL")?.TrimEnd('/') ?? "https://atlas.microsoft.com";

	private static readonly HttpClient httpClient = new();

	private static readonly JsonSerializerOptions jsonSerializerOptions = new() { Converters = { new JsonStringEnumConverter() } };

	[Function("Geocoding")]
	public async Task<IActionResult> Run(
		[HttpTrigger(AuthorizationLevel.Function, "get", Route = "geocoding")] HttpRequest req)
	{
		string? searchQuery = req.Query["q"];

		if (string.IsNullOrEmpty(searchQuery))
		{
			return new BadRequestResult();
		}

		string? language = I18n.GetValidLanguage(req.Query["lang"]);

		var azureMapsApiEndpoint = $"{azureMapsBaseUrl}/geocode";

		var requestUrl = new UriBuilder(azureMapsApiEndpoint);
		var query = System.Web.HttpUtility.ParseQueryString(string.Empty);
		query["api-version"] = "2026-01-01";
		query["subscription-key"] = azureMapsApiKey;
		query["query"] = searchQuery;
		requestUrl.Query = query.ToString() ?? string.Empty;

		var request = new HttpRequestMessage(HttpMethod.Get, requestUrl.ToString());
		if (language is not null)
		{
			request.Headers.Add("Accept-Language", language);
		}

		var response = await httpClient.SendAsync(request);

		if (!response.IsSuccessStatusCode)
		{
			logger.LogError("Azure Maps API request failed with status code: {AzureMapsStatusCode} response: {ResponseContent}", response.StatusCode, await response.Content.ReadAsStringAsync());
			return new StatusCodeResult(StatusCodes.Status502BadGateway);
		}

		var jsonContent = await response.Content.ReadAsStreamAsync();

		var azureMapsResponse = await JsonSerializer.DeserializeAsync<AzureMapsGeocodeResponse>(jsonContent, jsonSerializerOptions);

		var searchResults = azureMapsResponse?.features
			.Where(feature => feature.geometry.coordinates.Count is > 1)
			.OrderBy(feature => feature.properties.confidence)
			.DistinctBy(feature => feature.properties.address.formattedAddress)
			.Select(feature =>
			{
				var coordinates = feature.geometry.coordinates;
				return new Location
				{
					name = feature.properties.address.formattedAddress,
					coord = new Coordinates
					{
						lat = coordinates.ElementAt(1),
						lon = coordinates.ElementAt(0)
					}
				};
			}).ToArray();

		req.HttpContext.Response.Headers.Append("Cache-Control", "private, max-age=86400");
		req.HttpContext.Response.Headers.Append("X-Content-Type-Options", "nosniff");

		return new OkObjectResult(new { results = searchResults ?? Array.Empty<object>() });
	}
}

internal static class LinqExtensions
{
	public static IEnumerable<TSource> DistinctBy<TSource, TKey>
		(this IEnumerable<TSource> source, Func<TSource, TKey> keySelector)
	{
		HashSet<TKey> seenKeys = new();
		foreach (TSource element in source)
		{
			if (seenKeys.Add(keySelector(element)))
			{
				yield return element;
			}
		}
	}
}
