-- Datamodel: Server, im laufenden Playtest. Lässt den Spieler Runde um Runde neu einsteigen und sucht, was dabei jedes Mal mehr wird.
local RUNDEN = 8
local PAUSE = 4

local HttpService = game:GetService("HttpService")
local Stats = game:GetService("Stats")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")
local places = { workspace, player, game:GetService("ReplicatedStorage"), game:GetService("ServerStorage"), game:GetService("Lighting") }

local function count()
	local kinds, total = {}, 0
	for _, place in places do
		for index, item in place:GetDescendants() do
			if index % 5000 == 0 then task.wait() end
			local parent = item.Parent
			local kind = item.ClassName .. " in " .. (if parent then parent.Name else "nichts")
			kinds[kind] = (kinds[kind] or 0) + 1
			total += 1
		end
	end
	return kinds, total
end

local result = { runden = {}, waechst = {}, haengt = false }
local history = {}
for round = 1, RUNDEN do
	local ok, problem = pcall(function() player:LoadCharacterAsync() end)
	if not ok then
		result.haengt = true
		result.problem = tostring(problem)
		break
	end
	task.wait(PAUSE)
	local kinds, total = count()
	table.insert(history, kinds)
	table.insert(result.runden, { runde = round, instanzen = total, speicherMb = math.round(Stats:GetTotalMemoryUsageMb()) })
end

-- Die ersten zwei Runden zählen nicht, da lädt das Spiel noch nach. Danach muss es in jeder Runde mehr werden.
if #history >= 5 then
	for kind, last in history[#history] do
		local grows = true
		for index = 3, #history do
			if (history[index][kind] or 0) <= (history[index - 1][kind] or 0) then
				grows = false
				break
			end
		end
		if grows then table.insert(result.waechst, { art = kind, vorher = history[2][kind] or 0, nachher = last }) end
	end
	table.sort(result.waechst, function(a, b) return a.nachher - a.vorher > b.nachher - b.vorher end)
	while #result.waechst > 20 do table.remove(result.waechst) end
end
return HttpService:JSONEncode(result)
