-- Datamodel: Server, im laufenden Playtest. Stellt sehr kleine und sehr große Charaktere auf jeden Spawn: Passen sie hin, fallen sie durch?
local GROESSEN = { 0.6, 1, 1.6 }
local HOECHSTENS = 10

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function fresh()
	player:LoadCharacterAsync()
	local limit = os.clock() + 20
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 and humanoid.RootPart then task.wait(0.5) return character, humanoid end
		task.wait(0.1)
	end
	return nil, nil
end

local spawns = {}
for _, item in workspace:GetDescendants() do
	if item:IsA("SpawnLocation") and #spawns < HOECHSTENS then table.insert(spawns, item) end
end
local result = { spawns = #spawns, funde = {}, haengt = false }
if #spawns == 0 then result.offen = "Das Spiel hat keine Spawns" return HttpService:JSONEncode(result) end

for _, scale in GROESSEN do
	local character, humanoid = fresh()
	if not character then result.haengt = true break end
	character:ScaleTo(character:GetScale() * scale)
	task.wait(0.3)
	for _, spawn in spawns do
		if humanoid.Health <= 0 or not character.Parent then
			character, humanoid = fresh()
			if not character then result.haengt = true break end
			character:ScaleTo(character:GetScale() * scale)
		end
		local size = character:GetExtentsSize()
		local place = spawn.Position + Vector3.new(0, spawn.Size.Y / 2 + size.Y / 2 + 0.3, 0)
		local rules = OverlapParams.new()
		rules.FilterType = Enum.RaycastFilterType.Exclude
		rules.FilterDescendantsInstances = { character, spawn }
		rules.RespectCanCollide = true
		local touching = {}
		for _, part in workspace:GetPartBoundsInBox(CFrame.new(place), size * 0.8, rules) do
			if #touching < 5 then table.insert(touching, part:GetFullName()) end
		end
		character:PivotTo(CFrame.new(place))
		task.wait(1)
		local fell = humanoid.Health <= 0 or not character.Parent or character:GetPivot().Position.Y < spawn.Position.Y - 10
		if fell or #touching > 0 then
			table.insert(result.funde, { groesse = scale, spawn = spawn:GetFullName(), faellt = fell, stecktIn = touching })
		end
	end
	if result.haengt then break end
end
fresh()
return HttpService:JSONEncode(result)
