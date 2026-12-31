-- Datamodel: Edit. Lädt jedes Bild, jeden Ton, jedes Mesh und jede Animation und meldet, was fehlt, gesperrt oder gelöscht ist. Ändert nichts.
local HOECHSTENS = 1000

local ContentProvider = game:GetService("ContentProvider")
local HttpService = game:GetService("HttpService")
local FIELDS = {
	Decal = { "Texture" }, ImageLabel = { "Image" }, ImageButton = { "Image", "HoverImage", "PressedImage" }, Sound = { "SoundId" }, Animation = { "AnimationId" },
	MeshPart = { "MeshId", "TextureID" }, SpecialMesh = { "MeshId", "TextureId" }, ParticleEmitter = { "Texture" }, Beam = { "Texture" }, Trail = { "Texture" },
	Sky = { "SkyboxBk", "SkyboxDn", "SkyboxFt", "SkyboxLf", "SkyboxRt", "SkyboxUp" }, Shirt = { "ShirtTemplate" }, Pants = { "PantsTemplate" },
}
local PLACES = { "Workspace", "Lighting", "ReplicatedFirst", "ReplicatedStorage", "ServerStorage", "StarterGui", "StarterPack", "StarterPlayer", "SoundService" }

local where, items, count = {}, {}, 0
for _, name in PLACES do
	for index, item in game:GetService(name):GetDescendants() do
		if index % 5000 == 0 then task.wait() end
		local fields = FIELDS[item.ClassName] or (item:IsA("Decal") and FIELDS.Decal)
		if not fields then continue end
		local new = false
		for _, field in fields do
			local ok, id = pcall(function() return (item :: any)[field] end)
			if not ok or id == "" then continue end
			if not where[id] then
				if count >= HOECHSTENS then continue end
				where[id] = {}
				count += 1
				new = true
			end
			if #where[id] < 5 then table.insert(where[id], item:GetFullName()) end
		end
		if new then table.insert(items, item) end
	end
end

local result = { dateien = count, geladen = 0, kaputt = {}, abgeschnitten = count >= HOECHSTENS }
local reported = {}
for first = 1, #items, 50 do
	ContentProvider:PreloadAsync(table.move(items, first, math.min(first + 49, #items), 1, {}), function(id, status)
		if reported[id] then return end
		reported[id] = true
		if status == Enum.AssetFetchStatus.Success then
			result.geladen += 1
		else
			table.insert(result.kaputt, { id = id, status = status.Name, benutztVon = where[id] or {} })
		end
	end)
end
return HttpService:JSONEncode(result)
